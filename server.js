// ARQUIVO: meu-backend/server.js

require('dotenv').config(); // Carrega as variáveis do arquivo .env
const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const cors = require('cors');
const path = require('path');
// Importa a biblioteca do Groq
const Groq = require('groq-sdk');

const app = express();
const PORT = 3001;
const DB_FILE = path.join(__dirname, 'esportes.db');

// --- CONFIGURAÇÃO DA IA ---
const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });

// --- Middlewares ---

app.use(cors()); 
// Permite que o servidor entenda requisições com corpo em JSON
app.use(express.json());

// --- Servir Arquivos Estáticos (Frontend) ---
// Diz ao Express para servir os arquivos da pasta pai ('Front_Ronan')
app.use(express.static(path.join(__dirname, '..')));

// --- Conexão com o Banco de Dados ---
const db = new sqlite3.Database(DB_FILE, (err) => {
    if (err) {
        console.error("Erro ao conectar ao banco:", err.message);
    } else {
        console.log('Conectado com sucesso ao banco de dados esportes.db');
    }
});

/**
 * Função auxiliar para executar consultas no banco de dados com Promises,
 * permitindo o uso de async/await.
 * @param {string} sql - A consulta SQL a ser executada.
 * @param {Array} params - Os parâmetros para a consulta.
 * @returns {Promise<Array>}
 */
function queryDb(sql, params = []) {
    return new Promise((resolve, reject) => {
        db.all(sql, params, (err, rows) => (err ? reject(err) : resolve(rows)));
    });
}
// --- Rotas da API ---


app.get('/api/locais', (req, res) => {
    const sql = "SELECT * FROM locais_esportivos ORDER BY bairro, local"; // Tabela correta
    db.all(sql, [], (err, rows) => {
        if (err) {
            res.status(500).json({ error: err.message });
            return;
        }
        res.json({ data: rows });
    });
});

app.post('/api/chat', async (req, res) => {
    const userMessage = req.body.message;

    if (!userMessage) {
        return res.status(400).json({ error: 'Nenhuma mensagem fornecida.' });
    }

    if (!process.env.GROQ_API_KEY) {
        return res.status(500).json({ error: "A chave de API do Groq não foi configurada no servidor." });
    }

    try {
        // 1. Busca todos os locais do banco para dar contexto à IA usando a função com Promise
        const locais = await queryDb("SELECT * FROM locais_esportivos");

        // 2. Monta o prompt para a IA
        const systemPrompt = `
            Você é um assistente virtual para o aplicativo "Mapa Esportes Foz 2025".
            Sua personalidade é amigável e prestativa.
            Você tem acesso à seguinte lista de locais esportivos em Foz do Iguaçu em formato JSON:
            ${JSON.stringify(locais)}
            
            Sua tarefa é responder à pergunta do usuário.
            Se a resposta mencionar um ou mais locais da lista, sua resposta DEVE ser um JSON contendo duas chaves:
            1. "replyText": uma string com a sua resposta amigável em texto.
            2. "locationIds": um array com os números de 'id' dos locais que você mencionou.
            
            Se a pergunta não for sobre nenhum local específico da lista, responda como um JSON com a chave "replyText" e a chave "locationIds" como um array vazio [].
            
            Exemplo de resposta sobre o Costa Cavalcanti (id 23): {"replyText": "O Ginásio Costa Cavalcanti fica na Rua das...", "locationIds": [23]}
        `;

        // 3. Usa a biblioteca do Groq para se comunicar com a IA
        const chatCompletion = await groq.chat.completions.create({
            messages: [
                { role: "system", content: systemPrompt },
                { role: "user", content: userMessage }
            ],
            // O modelo 'llama3-8b-8192' foi descontinuado. Usando o sucessor recomendado.
            model: "llama-3.1-8b-instant", 
            temperature: 0.7,
            response_format: { type: "json_object" }, // Pede para a IA forçar uma saída em JSON
        });
        
        if (!chatCompletion || !chatCompletion.choices[0]?.message?.content) {
             return res.status(502).json({ error: "A IA não retornou uma resposta válida." });
        }

        const rawReply = chatCompletion.choices[0].message.content;

        // 4. Extrai o JSON da resposta da IA (o Groq com response_format já deve retornar JSON puro)
        const jsonMatch = rawReply.match(/```json\s*([\s\S]*?)\s*```/);
        const botReplyText = jsonMatch ? jsonMatch[1].trim() : rawReply.trim();
        
        try {
            // Tenta fazer o parse do JSON que a IA retornou
            const botReplyJson = JSON.parse(botReplyText);
            res.json(botReplyJson);
        } catch (parseError) {
            console.error("Erro ao fazer parse da resposta da IA. Resposta recebida:", botReplyText);
            // Se o parse falhar, envie a resposta como texto simples.
            res.json({
                replyText: "Não consegui processar a informação no formato correto, mas aqui está a resposta: " + botReplyText,
                locationIds: []
            });
        }
    } catch (error) {
        console.error("Erro na rota /api/chat (Groq):", error.message);
        res.status(500).json({ error: `Falha no servidor: ${error.message}` });
    }
});

app.listen(PORT, () => {
    console.log(`Servidor rodando em http://localhost:${PORT}`);
});
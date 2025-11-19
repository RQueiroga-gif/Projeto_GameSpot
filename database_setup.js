// ARQUIVO: meu-backend/database_setup.js

const fs = require('fs');
const path = require('path');
const XLSX = require('xlsx');
const sqlite3 = require('sqlite3').verbose();

// Nomes dos arquivos
const DB_FILE = 'esportes.db';
const XLSX_FILE = 'Locais das Praças Esportivas do Municipio 2025-  Atualizados.xlsx';

// Conecta ao banco de dados (cria o arquivo se não existir)
const db = new sqlite3.Database(path.join(__dirname, DB_FILE), (err) => {
    if (err) return console.error('Erro ao conectar ao banco:', err.message);
    console.log(`Conectado ao banco de dados SQLite em ${DB_FILE}`);
});

// Função para criar uma pausa (delay)
function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// Função principal assíncrona para controlar o fluxo
async function setupDatabase() {
  console.log('Iniciando a criação e população do banco de dados...');

  // Usamos db.run como uma Promise para garantir a execução sequencial
  const run = (query, params = []) => new Promise((resolve, reject) => {
    db.run(query, params, function(err) {
      if (err) reject(err);
      else resolve(this);
    });
  });

  // 1. Criar a tabela com os novos campos lat e lng
  await run(`DROP TABLE IF EXISTS locais_esportivos`);
  await run(`
      CREATE TABLE locais_esportivos (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          tipo TEXT NOT NULL,
          local TEXT NOT NULL,
          bairro TEXT,
          endereco TEXT,
          lat REAL,
          lng REAL
      )
  `);
  console.log('Tabela "locais_esportivos" criada com sucesso com campos lat/lng.');

  // 2. Ler o arquivo XLSX
  const locaisPath = path.join(__dirname, XLSX_FILE);
  if (!fs.existsSync(locaisPath)) {
    console.error(`Arquivo ${XLSX_FILE} não encontrado.`);
    return;
  }
  const workbook = XLSX.readFile(locaisPath);
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json(sheet);

  console.log(`Iniciando geocodificação e importação de ${rows.length} locais. Isso pode levar um tempo...`);

  // 3. Iterar sobre cada linha, geocodificar e inserir no banco
  for (const row of rows) {
    const { Tipo, Local, Bairro, Endereço } = row;
    if (!Tipo || !Local) continue;

    let lat = null;
    let lng = null;

    let enderecoBase = (Endereço || Local || '').replace(/\n/g, ' ').trim();
    let enderecoCompleto = `${enderecoBase}, Foz do Iguaçu, PR, Brasil`;

    try {
      const response = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(enderecoCompleto)}&limit=1`, {
        headers: { 'User-Agent': 'FozEsportesApp/1.0 (mapa-estudo-foz@exemplo.com)' }
      });
      const geoData = await response.json();

      if (geoData && geoData.length > 0) {
        lat = parseFloat(geoData[0].lat);
        lng = parseFloat(geoData[0].lon);
        console.log(`Sucesso para: ${Local} -> [${lat}, ${lng}]`);
      } else {
        console.warn(`Geocodificação falhou para: ${Local}`);
      }
    } catch (err) {
      console.error(`Erro na geocodificação para ${Local}:`, err.message);
    }

    await run(`INSERT INTO locais_esportivos (tipo, local, bairro, endereco, lat, lng) VALUES (?, ?, ?, ?, ?, ?)`, [Tipo, Local, Bairro, Endereço, lat, lng]);
    await delay(1100);
  }

  console.log(`Importação de "${XLSX_FILE}" concluída.`);
  db.close();
}

setupDatabase().catch(err => {
  console.error("Ocorreu um erro fatal durante a configuração do banco de dados:", err);
  db.close();
});
import sqlite3
from geopy.geocoders import Nominatim
from geopy.extra.rate_limiter import RateLimiter
import time

# Conectar ao banco
db_file = "esportes.db" # Corrigido para o mesmo nome usado pelo database_setup.js
conn = sqlite3.connect(db_file)
cursor = conn.cursor()

# --- PASSO DE DIAGNÓSTICO: Listar todas as tabelas no banco de dados ---
print("Verificando tabelas no banco de dados...")
cursor.execute("SELECT name FROM sqlite_master WHERE type='table';")
tables = cursor.fetchall()
print("Tabelas encontradas:", [table[0] for table in tables])

TABLE_NAME = "locais_esportivos" # EXEMPLO: Altere para o nome correto que apareceu na sua lista

# Adicionar colunas de latitude e longitude se não existirem
try:
    cursor.execute(f"ALTER TABLE {TABLE_NAME} ADD COLUMN latitude REAL")
    cursor.execute(f"ALTER TABLE {TABLE_NAME} ADD COLUMN longitude REAL")
    conn.commit()
    print(f"Colunas 'latitude' e 'longitude' adicionadas à tabela '{TABLE_NAME}'.")
except sqlite3.OperationalError as e:
    if "duplicate column name" in str(e):
        print("Colunas 'latitude' e 'longitude' já existem.")
    else:
        raise e

# Configurar o Geocoder (Serviço grátis do OpenStreetMap)
geolocator = Nominatim(user_agent="projeto_esportes_foz_estudante")
geocode = RateLimiter(geolocator.geocode, min_delay_seconds=1)

print("Buscando locais sem coordenadas...")
cursor.execute(f"SELECT rowid, endereco, bairro FROM {TABLE_NAME} WHERE latitude IS NULL")
locais = cursor.fetchall()

print(f"Encontrados {len(locais)} locais para atualizar. Isso pode demorar um pouco...")

for row in locais:
    id_row, endereco, bairro = row
    
    # --- LÓGICA DE LIMPEZA DE ENDEREÇO ---
    # Tenta remover informações extras (bairro, CEP) que podem confundir o geocoder.
    # Ex: "R. Lisboa, 510 - Jardim Alice I, Foz..." -> "R. Lisboa, 510"
    endereco_limpo = str(endereco).split(' - ')[0].strip()

    # Monta o endereço completo para busca
    busca = f"{endereco_limpo}, {bairro}, Foz do Iguaçu, Paraná, Brazil"
    
    try:
        location = geocode(busca, timeout=10)
        if location:
            print(f"✅ Achei: {busca} -> {location.latitude}, {location.longitude}")
            cursor.execute(f"UPDATE {TABLE_NAME} SET latitude = ?, longitude = ? WHERE rowid = ?", 
                           (location.latitude, location.longitude, id_row))
            conn.commit()
        else:
            print(f"❌ Não encontrado: {busca}")
    except Exception as e:
        print(f"Erro ao processar '{busca}': {e}")

print("Concluído!")
conn.close()
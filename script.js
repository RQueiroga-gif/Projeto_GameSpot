let map;
let academiasData = []; // Variável para armazenar os dados das academias
let markers = []; // Array para armazenar os marcadores do mapa

// Adiciona os marcadores no mapa
function adicionarMarcadores(data) {
  // Limpa marcadores antigos
  markers.forEach(m => m.marker.remove());
  markers = [];
  if (Array.isArray(data)) {
    data.forEach(item => {
      // Usa as coordenadas 'lat' e 'lng' que agora vêm do backend
      if (item.lat && item.lng) {
        const position = [parseFloat(item.lat), parseFloat(item.lng)];
        criarMarcador(position, item);
      } else {
        console.warn('Item sem coordenadas válidas recebido do backend:', item);
      }
    });
  }
}

// Função auxiliar para criar e adicionar um marcador
function criarMarcador(position, item) {
  const popupContent = `<b>${item.local || item.referencia || 'Academia'}</b><br>${item.endereco || item.bairro}`;
  const marker = L.marker(position).addTo(map).bindPopup(popupContent);
  markers.push({
    marker: marker,
    id: item.id
  });
}

document.addEventListener('DOMContentLoaded', function () {
  const btnMap = document.getElementById('btnMap');
  const btnList = document.getElementById('btnList');
  const mapView = document.getElementById('mapView');
  const listView = document.getElementById('listView');
  const loadingSpinner = document.getElementById('loadingSpinner');
  
  // Garante que os elementos existem antes de adicionar eventos
  if (!btnMap || !btnList || !mapView || !listView) {
    console.error("Elementos da interface não encontrados. Verifique os IDs no HTML.");
    return;
  }

  // Função para alternar a visualização
  function toggleView(showMap) {
    mapView.classList.toggle('active-view', showMap);
    listView.classList.toggle('active-view', !showMap);
    btnMap.classList.toggle('active', showMap);
    btnList.classList.toggle('active', !showMap);
  }

  btnMap.addEventListener('click', () => toggleView(true));
  btnList.addEventListener('click', () => toggleView(false));

  // Define a visualização inicial (mapa)
  toggleView(true);

  // Inicializa o mapa Leaflet
  map = L.map('map').setView([-25.5419, -54.5882], 13);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '© <a href="http://www.openstreetmap.org/copyright">OpenStreetMap</a>'
  }).addTo(map);

  // Carrega os dados das academias
  loadingSpinner.style.display = 'flex'; // Mostra o spinner
  fetch('http://localhost:3001/api/locais')
    .then(response => response.json())
    .then(data => {
      academiasData = data.data; // Armazena os dados globalmente
      renderAcademias(academiasData); // Renderiza a lista uma vez
      adicionarMarcadores(academiasData); // Adiciona os marcadores no mapa
    })
    .catch(() => {
      listView.innerHTML = '<h2>Academias</h2><p>Erro ao carregar dados do servidor.</p>';
    })
    .finally(() => {
      loadingSpinner.style.display = 'none'; // Esconde o spinner
    });
});

// Integração com backend Node.js
function renderAcademias(data) {
  const listView = document.getElementById('listView');
  let html = '<h2>Academias em Foz do Iguaçu</h2>';
  
  if (Array.isArray(data) && data.length > 0) {
    data.forEach(item => {
      // Adiciona um data-attribute com o ID do item
      html += `<div class="gym-card" data-id="${item.id}">
        <h3>${item.local || item.referencia || 'Academia'}</h3>
        <p>${item.endereco || item.bairro || ''}</p>
      </div>`;
    });
  } else {
    html += '<p>Nenhuma academia encontrada.</p>';
  }
  listView.innerHTML = html;

  // Adiciona eventos de clique aos novos cards
  document.querySelectorAll('.gym-card').forEach(card => {
    card.addEventListener('click', function() {
      const id = this.getAttribute('data-id');
      const targetMarker = markers.find(m => m.id == id);
      if (targetMarker) {
        toggleView(true); // Muda para a visão do mapa
        map.setView(targetMarker.marker.getLatLng(), 17);
        targetMarker.marker.openPopup();
      }
    });
  });
}

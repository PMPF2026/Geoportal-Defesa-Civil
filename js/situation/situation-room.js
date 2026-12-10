/**
 * Portal Defesa Civil Passo Fundo - WebGIS Institucional
 * Módulo: Sala de Situação & Monitoramento Multitelas (Desktop)
 * 
 * Permite visualização simultânea em mosaico 2x2 e foco individual
 * de Windy, Ventusky, Satélites Meteorológicos, Radares e Rios Locais.
 */

export class SituationRoomUI {
  constructor(layerManager) {
    this.layerManager = layerManager;
    this.isOpen = false;
    this.isFullscreen = false;
    this.maximizedPanelId = null;
    this.initialized = false;
    this.riverRefreshTimer = null;

    // Configuração inicial padrão dos 4 quadrantes (Foco Passo Fundo/RS)
    this.panels = [
      {
        id: 1,
        title: 'Painel 1',
        source: 'windy',
        currentLayer: 'thunder',
        name: 'Windy — Tempestades'
      },
      {
        id: 2,
        title: 'Painel 2',
        source: 'goes16',
        currentLayer: 'ir_interactive',
        name: 'Satélite GOES-16 — Tempo Real'
      },
      {
        id: 3,
        title: 'Painel 3',
        source: 'radar_rs',
        currentLayer: 'mosaico_sul',
        name: 'Radares Sul RS (REDEMET)'
      },
      {
        id: 4,
        title: 'Painel 4',
        source: 'ventusky',
        currentLayer: 'cape',
        name: 'Ventusky — CAPE (ECMWF)'
      }
    ];

    // Passo Fundo / RS Coordinates
    this.lat = -28.2628;
    this.lon = -52.4067;
    this.directSatCleanups = new Map();
  }

  init() {
    this.bindGlobalEvents();
  }

  bindGlobalEvents() {
    const openBtn = document.getElementById('btn-open-situation-room');
    const modal = document.getElementById('situation-room-modal');
    const closeBtn = document.getElementById('btn-close-situation-room');
    const fsBtn = document.getElementById('btn-fs-situation-room');
    const resetGridBtn = document.getElementById('btn-reset-grid-situation-room');
    const refreshBtn = document.getElementById('btn-refresh-situation-room');

    if (openBtn) {
      openBtn.addEventListener('click', () => this.open());
    }

    if (closeBtn) {
      closeBtn.addEventListener('click', () => this.close());
    }

    if (fsBtn) {
      fsBtn.addEventListener('click', () => this.toggleFullscreen());
    }

    if (resetGridBtn) {
      resetGridBtn.addEventListener('click', () => this.restoreGrid());
    }

    if (refreshBtn) {
      refreshBtn.addEventListener('click', () => this.refreshAllPanels());
    }

    // Tecla ESC para fechar
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.isOpen) {
        if (this.maximizedPanelId !== null) {
          this.restoreGrid();
        } else {
          this.close();
        }
      }
    });
  }

  open() {
    const modal = document.getElementById('situation-room-modal');
    if (!modal) return;

    modal.classList.add('active');
    this.isOpen = true;

    // Renderizar painéis sob demanda na primeira abertura
    if (!this.initialized) {
      this.renderPanels();
      this.initialized = true;
    } else {
      // Se já inicializado, atualizar dados dos rios
      this.updateLocalRiverData();
    }

    // Iniciar ciclo de atualização automática de telemetria a cada 45 segundos
    this.startRiverRefreshCycle();
  }

  close() {
    const modal = document.getElementById('situation-room-modal');
    if (modal) modal.classList.remove('active');
    this.isOpen = false;

    this.stopRiverRefreshCycle();

    if (document.fullscreenElement && this.isFullscreen) {
      document.exitFullscreen().catch(() => {});
      this.isFullscreen = false;
    }
  }

  startRiverRefreshCycle() {
    this.stopRiverRefreshCycle();
    this.riverRefreshTimer = setInterval(() => {
      if (this.isOpen) {
        this.updateLocalRiverData();
      }
    }, 45000);
  }

  stopRiverRefreshCycle() {
    if (this.riverRefreshTimer) {
      clearInterval(this.riverRefreshTimer);
      this.riverRefreshTimer = null;
    }
  }

  toggleFullscreen() {
    const modal = document.getElementById('situation-room-modal');
    if (!modal) return;

    if (!document.fullscreenElement) {
      modal.requestFullscreen().then(() => {
        this.isFullscreen = true;
        const fsBtn = document.getElementById('btn-fs-situation-room');
        if (fsBtn) fsBtn.innerHTML = '<span>🗗</span><span>Janela</span>';
      }).catch(err => {
        console.warn('Erro ao entrar em fullscreen:', err);
      });
    } else {
      document.exitFullscreen().then(() => {
        this.isFullscreen = false;
        const fsBtn = document.getElementById('btn-fs-situation-room');
        if (fsBtn) fsBtn.innerHTML = '<span>⛶</span><span>Tela Cheia</span>';
      }).catch(() => {});
    }
  }

  restoreGrid() {
    this.maximizedPanelId = null;
    const grid = document.getElementById('situation-grid');
    if (grid) grid.classList.remove('has-maximized');

    document.querySelectorAll('.situation-panel').forEach(panel => {
      panel.classList.remove('is-maximized');
      const maxBtn = panel.querySelector('.btn-maximize-panel');
      if (maxBtn) {
        maxBtn.innerHTML = '<span>⛶ Maximizar</span>';
        maxBtn.title = 'Maximizar Quadrante';
      }
    });
  }

  toggleMaximize(panelId) {
    const grid = document.getElementById('situation-grid');
    const panelEl = document.getElementById(`situation-panel-${panelId}`);
    if (!grid || !panelEl) return;

    if (this.maximizedPanelId === panelId) {
      this.restoreGrid();
    } else {
      this.maximizedPanelId = panelId;
      grid.classList.add('has-maximized');
      document.querySelectorAll('.situation-panel').forEach(p => p.classList.remove('is-maximized'));
      panelEl.classList.add('is-maximized');

      const maxBtn = panelEl.querySelector('.btn-maximize-panel');
      if (maxBtn) {
        maxBtn.innerHTML = '<span>🗗 Restaurar</span>';
        maxBtn.title = 'Restaurar Grade 2x2';
      }
    }
  }

  renderPanels() {
    const grid = document.getElementById('situation-grid');
    if (!grid) return;

    grid.innerHTML = '';

    this.panels.forEach(config => {
      const panelEl = document.createElement('div');
      panelEl.className = 'situation-panel';
      panelEl.id = `situation-panel-${config.id}`;

      panelEl.innerHTML = `
        <div class="panel-top-bar">
          <div class="panel-header-row">
            <div class="panel-left-meta">
              <span class="panel-badge-id">TELA ${config.id}</span>
              <select class="panel-select-source" data-panel-id="${config.id}">
                <option value="windy" ${config.source === 'windy' ? 'selected' : ''}>Windy.com</option>
                <option value="ventusky" ${config.source === 'ventusky' ? 'selected' : ''}>Ventusky</option>
                <option value="goes16" ${config.source === 'goes16' ? 'selected' : ''}>Satélite GOES-16 (NOAA)</option>
                <option value="radar_rs" ${config.source === 'radar_rs' ? 'selected' : ''}>Radares Sul RS (REDEMET)</option>
                <option value="rios_pf" ${config.source === 'rios_pf' ? 'selected' : ''}>Nível Rios Passo Fundo</option>
              </select>
            </div>

            <div class="panel-actions">
              <button class="panel-action-btn btn-open-external" data-panel-id="${config.id}" title="Abrir na Plataforma Oficial (Nova Guia)">
                <span>↗ Site Oficial</span>
              </button>
              <button class="panel-action-btn btn-maximize-panel" data-panel-id="${config.id}" title="Maximizar Quadrante">
                <span>⛶ Maximizar</span>
              </button>
            </div>
          </div>

          <div class="panel-layers-bar" id="layers-bar-${config.id}">
            <!-- Botões Rápidos de Camadas gerados dinamicamente -->
          </div>
        </div>

        <div class="panel-view-container" id="panel-view-${config.id}">
          <div class="panel-loading-spinner" id="spinner-${config.id}">
            <div class="panel-spinner-ring"></div>
            <span>Carregando monitoramento...</span>
          </div>
          <iframe class="panel-iframe" id="iframe-${config.id}" allow="geolocation; fullscreen"></iframe>
        </div>
      `;

      grid.appendChild(panelEl);

      // Renderizar botões rápidos de camada
      this.renderLayerButtons(config.id);

      // Carregar conteúdo inicial
      this.loadPanelContent(config.id);

      // Eventos do quadrante
      const selectSource = panelEl.querySelector('.panel-select-source');
      selectSource.addEventListener('change', (e) => {
        this.changeSource(config.id, e.target.value);
      });

      const maxBtn = panelEl.querySelector('.btn-maximize-panel');
      maxBtn.addEventListener('click', () => {
        this.toggleMaximize(config.id);
      });

      const extBtn = panelEl.querySelector('.btn-open-external');
      extBtn.addEventListener('click', () => {
        this.openExternal(config.id);
      });
    });
  }

  renderLayerButtons(panelId) {
    const config = this.panels.find(p => p.id === panelId);
    const container = document.getElementById(`layers-bar-${panelId}`);
    if (!config || !container) return;

    container.innerHTML = '';

    if (config.source === 'windy') {
      const layers = [
        { id: 'radar', label: '🌧️ Radar' },
        { id: 'satellite', label: '🛰️ Satélite' },
        { id: 'wind', label: '💨 Vento' },
        { id: 'rain', label: '⛈️ Chuva/Trovão' },
        { id: 'thunder', label: '⚡ Tempestades' },
        { id: 'rainAccu', label: '💧 Acumulado' },
        { id: 'temp', label: '🌡️ Temperatura' },
        { id: 'clouds', label: '☁️ Nuvens' }
      ];

      layers.forEach(l => {
        const btn = document.createElement('button');
        btn.className = `layer-quick-btn ${config.currentLayer === l.id ? 'active' : ''}`;
        btn.innerHTML = l.label;
        btn.addEventListener('click', () => {
          this.setLayer(panelId, l.id);
        });
        container.appendChild(btn);
      });
    } else if (config.source === 'ventusky') {
      const layers = [
        { id: 'cape', label: '⛈️ CAPE (ECMWF)' },
        { id: 'radar', label: '🌧️ Radar' },
        { id: 'satellite', label: '🛰️ Satélite' },
        { id: 'wind', label: '💨 Vento' },
        { id: 'gust', label: '💨 Rajadas' },
        { id: 'rain', label: '⛈️ Chuva 3h' },
        { id: 'thunder', label: '⚡ Trovoadas' },
        { id: 'temp', label: '🌡️ Temperatura' }
      ];

      layers.forEach(l => {
        const btn = document.createElement('button');
        btn.className = `layer-quick-btn ${config.currentLayer === l.id ? 'active' : ''}`;
        btn.innerHTML = l.label;
        btn.addEventListener('click', () => {
          this.setLayer(panelId, l.id);
        });
        container.appendChild(btn);
      });
    } else if (config.source === 'goes16') {
      const layers = [
        { id: 'ir_interactive', label: '🛰️ Infravermelho (Animado)' },
        { id: 'geo_interactive', label: '🌍 GeoColor (Animado)' },
        { id: 'noaa_ir', label: '🔴 NOAA Direto IR' },
        { id: 'noaa_geo', label: '🌍 NOAA Direto GeoColor' },
        { id: 'noaa_wv', label: '💧 NOAA Vapor d\'Água' }
      ];

      layers.forEach(l => {
        const btn = document.createElement('button');
        btn.className = `layer-quick-btn ${config.currentLayer === l.id ? 'active' : ''}`;
        btn.innerHTML = l.label;
        btn.addEventListener('click', () => {
          this.setLayer(panelId, l.id);
        });
        container.appendChild(btn);
      });
    } else if (config.source === 'radar_rs') {
      const layers = [
        { id: 'mosaico_sul', label: '📡 Mosaico Sul RS' },
        { id: 'morro_igreja', label: '📡 Morro da Igreja' },
        { id: 'cangucu', label: '📡 Canguçu' }
      ];

      layers.forEach(l => {
        const btn = document.createElement('button');
        btn.className = `layer-quick-btn ${config.currentLayer === l.id ? 'active' : ''}`;
        btn.innerHTML = l.label;
        btn.addEventListener('click', () => {
          this.setLayer(panelId, l.id);
        });
        container.appendChild(btn);
      });
    } else if (config.source === 'rios_pf') {
      const btn = document.createElement('button');
      btn.className = 'layer-quick-btn active';
      btn.innerHTML = '🌊 Cotas & Sensores Ao Vivo';
      container.appendChild(btn);
    }
  }

  setLayer(panelId, layerId) {
    const config = this.panels.find(p => p.id === panelId);
    if (!config) return;

    config.currentLayer = layerId;
    this.renderLayerButtons(panelId);
    this.loadPanelContent(panelId);
  }

  changeSource(panelId, newSource) {
    const config = this.panels.find(p => p.id === panelId);
    if (!config) return;

    config.source = newSource;
    if (newSource === 'windy') {
      config.currentLayer = 'radar';
    } else if (newSource === 'ventusky') {
      config.currentLayer = 'rain';
    } else if (newSource === 'goes16') {
      config.currentLayer = 'ir_interactive';
    } else if (newSource === 'radar_rs') {
      config.currentLayer = 'mosaico_sul';
    } else if (newSource === 'rios_pf') {
      config.currentLayer = 'live';
    }

    this.renderLayerButtons(panelId);
    this.loadPanelContent(panelId);
  }

  cleanupDirectSatPanel(panelId) {
    const cleanup = this.directSatCleanups.get(panelId);
    if (cleanup) {
      cleanup();
      this.directSatCleanups.delete(panelId);
    }
  }

  loadPanelContent(panelId) {
    const config = this.panels.find(p => p.id === panelId);
    const viewContainer = document.getElementById(`panel-view-${panelId}`);
    const spinner = document.getElementById(`spinner-${panelId}`);
    if (!config || !viewContainer) return;

    // Limpa listeners/observers de visualizador NOAA anterior, se houver
    this.cleanupDirectSatPanel(panelId);

    // Caso 1: Nível dos Rios de Passo Fundo
    if (config.source === 'rios_pf') {
      this.renderLocalRiversCard(panelId, viewContainer);
      if (spinner) spinner.classList.add('loaded');
      return;
    }

    // Caso 2: Imagem Direta de Alta Resolução da NOAA STAR (Otimizada + Zoom/Pan)
    if (config.source === 'goes16' && config.currentLayer.startsWith('noaa_')) {
      this.renderDirectNoaaSatelliteView(panelId, viewContainer, config.currentLayer);
      if (spinner) spinner.classList.add('loaded');
      return;
    }

    // Caso 3: Iframe Interativo (Windy, Ventusky, Radares)
    let iframe = document.getElementById(`iframe-${panelId}`);
    if (!iframe) {
      viewContainer.innerHTML = `
        <div class="panel-loading-spinner" id="spinner-${panelId}">
          <div class="panel-spinner-ring"></div>
          <span>Carregando monitoramento...</span>
        </div>
        <iframe class="panel-iframe" id="iframe-${panelId}" allow="geolocation; fullscreen"></iframe>
      `;
      iframe = document.getElementById(`iframe-${panelId}`);
    }

    if (spinner) spinner.classList.remove('loaded');

    // Timer de segurança para esconder o spinner caso o evento onload de cross-origin atrase
    const safetyTimer = setTimeout(() => {
      const sp = document.getElementById(`spinner-${panelId}`);
      if (sp) sp.classList.add('loaded');
    }, 2500);

    iframe.onload = () => {
      clearTimeout(safetyTimer);
      const sp = document.getElementById(`spinner-${panelId}`);
      if (sp) sp.classList.add('loaded');
    };

    const url = this.buildUrl(config);
    iframe.src = url;
  }

  renderDirectNoaaSatelliteView(panelId, container, layerId) {
    let basePath = 'https://cdn.star.nesdis.noaa.gov/GOES16/ABI/SECTOR/ssa/13';
    let title = 'Canal 13 — Infravermelho Limpo (10.3 µm)';
    let subtitleBase = 'Topos Frios e Convecção · NOAA STAR';

    if (layerId === 'noaa_geo') {
      basePath = 'https://cdn.star.nesdis.noaa.gov/GOES16/ABI/SECTOR/ssa/GEOCOLOR';
      title = 'GeoColor — Cores Verdadeiras & Noturno';
      subtitleBase = 'Visão Multiespectral · NOAA STAR';
    } else if (layerId === 'noaa_wv') {
      basePath = 'https://cdn.star.nesdis.noaa.gov/GOES16/ABI/SECTOR/ssa/09';
      title = 'Canal 09 — Vapor d\'Água (6.9 µm)';
      subtitleBase = 'Dinâmica Atmosférica · NOAA STAR';
    }

    // Apenas a Tela 2 (tela dedicada de Satélite) abre já focada no Sul do Brasil / RS
    const autoFocusRS = panelId === 2;
    const RS_FOCUS_FX = 0.545;
    const RS_FOCUS_FY = 0.345;
    const RS_FOCUS_SCALE = 2.8;
    const MIN_SCALE = 1.0;
    const MAX_SCALE = 6.0;

    let quality = 'hd'; // 'hd' = 1800x1080 (~1 MB) | '4k' = 3600x2160 (~3 MB)
    let scale = 1.0;
    let tx = 0;
    let ty = 0;
    let isFocusedRS = autoFocusRS;
    let initialLoadDone = false;
    let isPanning = false;
    let panStartX = 0;
    let panStartY = 0;
    let panOriginTx = 0;
    let panOriginTy = 0;

    const getImageUrl = (forceFresh = false) => {
      const file = quality === '4k' ? '3600x2160.jpg' : '1800x1080.jpg';
      const token = forceFresh ? Date.now() : Math.floor(Date.now() / 300000);
      return `${basePath}/${file}?t=${token}`;
    };

    container.innerHTML = `
      <div class="direct-sat-view">
        <div class="direct-sat-header-info">
          <div>
            <div class="direct-sat-title">🛰️ ${title}</div>
            <div class="direct-sat-sub" id="noaa-sub-${panelId}">${subtitleBase} · Full HD (Rápido)</div>
          </div>
        </div>

        <div class="direct-sat-img-wrapper" id="noaa-wrapper-${panelId}">
          <div class="direct-sat-loading" id="noaa-loading-${panelId}">
            <div class="panel-spinner-ring"></div>
            <span>Carregando imagem NOAA...</span>
          </div>
          <img
            src="${getImageUrl(false)}"
            alt="Satélite GOES-16 NOAA"
            class="direct-sat-img"
            id="noaa-img-${panelId}"
            draggable="false"
          />
        </div>

        <div class="direct-sat-hint">Roda do mouse: zoom · Arraste: mover</div>

        <div class="direct-sat-controls">
          <button class="direct-sat-ctrl-btn" id="btn-zoom-out-${panelId}" title="Afastar zoom (-)">−</button>
          <span class="direct-sat-zoom-level" id="noaa-zoom-label-${panelId}">1.0×</span>
          <button class="direct-sat-ctrl-btn" id="btn-zoom-in-${panelId}" title="Aproximar zoom (+)">+</button>
          <span class="direct-sat-ctrl-sep"></span>
          <button class="direct-sat-ctrl-btn ${autoFocusRS ? 'active' : ''}" id="btn-focus-rs-${panelId}" title="Centralizar no Sul do Brasil / Passo Fundo">🎯 RS</button>
          <button class="direct-sat-ctrl-btn ${!autoFocusRS ? 'active' : ''}" id="btn-reset-zoom-${panelId}" title="Visão geral da América do Sul (1:1)">🌎 Geral</button>
          <span class="direct-sat-ctrl-sep"></span>
          <button class="direct-sat-ctrl-btn" id="btn-quality-noaa-${panelId}" title="Alternar resolução: Full HD (~1 MB) ou 4K (~3 MB)">HD</button>
          <button class="direct-sat-ctrl-btn" id="btn-reload-noaa-${panelId}" title="Baixar imagem mais recente da NOAA">🔄</button>
        </div>
      </div>
    `;

    const wrapper = container.querySelector(`#noaa-wrapper-${panelId}`);
    const img = container.querySelector(`#noaa-img-${panelId}`);
    const loadingEl = container.querySelector(`#noaa-loading-${panelId}`);
    const subEl = container.querySelector(`#noaa-sub-${panelId}`);
    const zoomLabel = container.querySelector(`#noaa-zoom-label-${panelId}`);
    const btnZoomIn = container.querySelector(`#btn-zoom-in-${panelId}`);
    const btnZoomOut = container.querySelector(`#btn-zoom-out-${panelId}`);
    const btnFocusRS = container.querySelector(`#btn-focus-rs-${panelId}`);
    const btnReset = container.querySelector(`#btn-reset-zoom-${panelId}`);
    const btnQuality = container.querySelector(`#btn-quality-noaa-${panelId}`);
    const btnReload = container.querySelector(`#btn-reload-noaa-${panelId}`);

    const clampTransform = () => {
      if (!wrapper || !img) return;
      const w = wrapper.clientWidth;
      const h = wrapper.clientHeight;
      const imgW = img.offsetWidth;
      const imgH = img.offsetHeight;
      if (!w || !h || !imgW || !imgH) return;

      const maxTx = Math.max(0, (imgW * scale - w) / 2);
      const maxTy = Math.max(0, (imgH * scale - h) / 2);
      tx = Math.max(-maxTx, Math.min(maxTx, tx));
      ty = Math.max(-maxTy, Math.min(maxTy, ty));
    };

    const applyTransform = (animate = false) => {
      if (!img || !wrapper) return;
      clampTransform();
      img.classList.toggle('smooth-transform', animate);
      img.style.transform = `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0) scale(${scale.toFixed(3)})`;
      wrapper.classList.toggle('can-pan', scale > 1.01);
      if (zoomLabel) zoomLabel.textContent = `${scale.toFixed(1)}×`;
      if (btnFocusRS) btnFocusRS.classList.toggle('active', isFocusedRS);
      if (btnReset) btnReset.classList.toggle('active', !isFocusedRS && scale <= 1.05);
    };

    const focusSulRS = (animate = true) => {
      if (!img || !img.offsetWidth || !img.offsetHeight) return;
      scale = RS_FOCUS_SCALE;
      tx = -(RS_FOCUS_FX - 0.5) * img.offsetWidth * scale;
      ty = -(RS_FOCUS_FY - 0.5) * img.offsetHeight * scale;
      isFocusedRS = true;
      applyTransform(animate);
    };

    const resetOverview = (animate = true) => {
      scale = MIN_SCALE;
      tx = 0;
      ty = 0;
      isFocusedRS = false;
      applyTransform(animate);
    };

    const zoomAtPoint = (nextScale, clientX, clientY, animate = false) => {
      if (!wrapper) return;
      const clampedScale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, nextScale));
      if (Math.abs(clampedScale - scale) < 0.001) return;

      const rect = wrapper.getBoundingClientRect();
      const mx = clientX - (rect.left + rect.width / 2);
      const my = clientY - (rect.top + rect.height / 2);
      const ratio = clampedScale / scale;

      tx = mx - (mx - tx) * ratio;
      ty = my - (my - ty) * ratio;
      scale = clampedScale;
      isFocusedRS = false;
      if (scale <= 1.01) {
        scale = MIN_SCALE;
        tx = 0;
        ty = 0;
      }
      applyTransform(animate);
    };

    const zoomByStep = (factor) => {
      if (!wrapper) return;
      const rect = wrapper.getBoundingClientRect();
      zoomAtPoint(scale * factor, rect.left + rect.width / 2, rect.top + rect.height / 2, true);
    };

    // Eventos de carregamento da imagem
    const onImgLoad = () => {
      if (loadingEl) loadingEl.classList.add('hidden');
      img.classList.add('loaded');
      if (!initialLoadDone) {
        initialLoadDone = true;
        if (autoFocusRS) {
          focusSulRS(false);
        } else {
          resetOverview(false);
        }
      } else if (isFocusedRS) {
        focusSulRS(false);
      } else {
        applyTransform(false);
      }
    };

    const onImgError = () => {
      if (loadingEl) {
        loadingEl.classList.remove('hidden');
        loadingEl.innerHTML = '<span>⚠️ Falha ao carregar imagem NOAA. Clique em 🔄 para tentar novamente.</span>';
      }
    };

    img.addEventListener('load', onImgLoad);
    img.addEventListener('error', onImgError);
    if (img.complete && img.naturalWidth > 0) {
      onImgLoad();
    }

    // Zoom suave via roda do mouse
    const onWheel = (e) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.22 : 1 / 1.22;
      zoomAtPoint(scale * factor, e.clientX, e.clientY, false);
    };
    wrapper.addEventListener('wheel', onWheel, { passive: false });

    // Duplo clique: alterna entre foco no RS e visão geral
    const onDblClick = (e) => {
      e.preventDefault();
      if (scale <= 1.2) {
        zoomAtPoint(RS_FOCUS_SCALE, e.clientX, e.clientY, true);
      } else {
        resetOverview(true);
      }
    };
    wrapper.addEventListener('dblclick', onDblClick);

    // Arraste (Pan) com mouse
    const onMouseDown = (e) => {
      if (e.button !== 0 || scale <= 1.01) return;
      e.preventDefault();
      isPanning = true;
      isFocusedRS = false;
      panStartX = e.clientX;
      panStartY = e.clientY;
      panOriginTx = tx;
      panOriginTy = ty;
      wrapper.classList.add('is-panning');
      img.classList.remove('smooth-transform');
    };

    const onMouseMove = (e) => {
      if (!isPanning) return;
      tx = panOriginTx + (e.clientX - panStartX);
      ty = panOriginTy + (e.clientY - panStartY);
      applyTransform(false);
    };

    const onMouseUp = () => {
      if (!isPanning) return;
      isPanning = false;
      wrapper.classList.remove('is-panning');
    };

    wrapper.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);

    // Botões de controle
    if (btnZoomIn) btnZoomIn.addEventListener('click', () => zoomByStep(1.35));
    if (btnZoomOut) btnZoomOut.addEventListener('click', () => zoomByStep(1 / 1.35));
    if (btnFocusRS) btnFocusRS.addEventListener('click', () => focusSulRS(true));
    if (btnReset) btnReset.addEventListener('click', () => resetOverview(true));

    if (btnQuality) {
      btnQuality.addEventListener('click', () => {
        quality = quality === 'hd' ? '4k' : 'hd';
        btnQuality.textContent = quality === '4k' ? '4K' : 'HD';
        btnQuality.classList.toggle('quality-4k', quality === '4k');
        if (subEl) {
          subEl.textContent = quality === '4k'
            ? `${subtitleBase} · 4K Alta Nitidez`
            : `${subtitleBase} · Full HD (Rápido)`;
        }
        if (loadingEl) {
          loadingEl.innerHTML = `<div class="panel-spinner-ring"></div><span>Carregando ${quality === '4k' ? '4K' : 'Full HD'}...</span>`;
          loadingEl.classList.remove('hidden');
        }
        img.src = getImageUrl(false);
      });
    }

    if (btnReload) {
      btnReload.addEventListener('click', () => {
        if (loadingEl) {
          loadingEl.innerHTML = '<div class="panel-spinner-ring"></div><span>Atualizando satélite...</span>';
          loadingEl.classList.remove('hidden');
        }
        img.src = getImageUrl(true);
      });
    }

    // Reajusta enquadramento automaticamente ao maximizar/restaurar painel
    let resizeObserver = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => {
        if (!initialLoadDone) return;
        if (isFocusedRS) {
          focusSulRS(false);
        } else {
          applyTransform(false);
        }
      });
      resizeObserver.observe(wrapper);
    }

    // Registra limpeza de recursos quando o painel trocar de camada/fonte
    this.directSatCleanups.set(panelId, () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
      if (resizeObserver) resizeObserver.disconnect();
    });
  }

  buildUrl(config) {
    const { source, currentLayer } = config;

    if (source === 'windy') {
      let overlay = currentLayer;
      let product = 'ecmwf';
      let zoom = 8;
      if (overlay === 'radar') product = 'radar';
      if (overlay === 'satellite') product = 'satellite';
      if (overlay === 'thunder') zoom = 6;

      return `https://embed.windy.com/embed.html?lat=${this.lat}&lon=${this.lon}&zoom=${zoom}&level=surface&overlay=${overlay}&product=${product}&menu=&message=true&marker=true&calendar=now&pressure=true&type=map&location=coordinates&detail=&metricWind=km%2Fh&metricTemp=%C2%B0C&radarRange=-1`;
    }

    if (source === 'ventusky') {
      if (currentLayer === 'cape') {
        return `https://www.ventusky.com/pt/tempestades-mapa/cape#p=${this.lat.toFixed(2)};${this.lon.toFixed(2)};6&m=ecmwf_hres`;
      }

      let l = 'rain-3h';
      if (currentLayer === 'radar') l = 'radar';
      if (currentLayer === 'satellite') l = 'satellite';
      if (currentLayer === 'wind') l = 'wind-10m';
      if (currentLayer === 'gust') l = 'gust';
      if (currentLayer === 'rain') l = 'rain-3h';
      if (currentLayer === 'thunder') l = 'thunder';
      if (currentLayer === 'temp') l = 'temperature-2m';

      return `https://www.ventusky.com/?p=${this.lat.toFixed(2)};${this.lon.toFixed(2)};8&l=${l}`;
    }

    if (source === 'goes16') {
      // Satélite GOES-16 com animação interativa e marcador azul nativo fixo sobre Passo Fundo
      if (currentLayer === 'geo_interactive') {
        return `https://embed.windy.com/embed.html?lat=${this.lat}&lon=${this.lon}&zoom=6&level=surface&overlay=satellite&product=visible&menu=&message=true&marker=true&calendar=now&pressure=&type=map&location=coordinates&detail=&metricWind=km%2Fh&metricTemp=%C2%B0C&radarRange=-1`;
      }
      // Padrão: Windy GOES-16 Infravermelho centrado no RS / Passo Fundo com marcador azul nativo
      return `https://embed.windy.com/embed.html?lat=${this.lat}&lon=${this.lon}&zoom=6&level=surface&overlay=satellite&product=satellite&menu=&message=true&marker=true&calendar=now&pressure=&type=map&location=coordinates&detail=&metricWind=km%2Fh&metricTemp=%C2%B0C&radarRange=-1`;
    }

    if (source === 'radar_rs') {
      let lat = this.lat;
      let lon = this.lon;
      let zoom = 7;
      if (currentLayer === 'morro_igreja') {
        lat = -28.12; lon = -49.48; zoom = 8;
      } else if (currentLayer === 'cangucu') {
        lat = -31.39; lon = -52.68; zoom = 8;
      }
      return `https://embed.windy.com/embed.html?lat=${lat}&lon=${lon}&zoom=${zoom}&level=surface&overlay=radar&product=radar&menu=&message=true&marker=true&calendar=now&pressure=&type=map&location=coordinates&detail=&metricWind=km%2Fh&metricTemp=%C2%B0C&radarRange=-1`;
    }

    return 'about:blank';
  }

  openExternal(panelId) {
    const config = this.panels.find(p => p.id === panelId);
    if (!config) return;

    let externalUrl = `https://www.windy.com/?${this.lat},${this.lon},8`;

    if (config.source === 'ventusky') {
      externalUrl = config.currentLayer === 'cape'
        ? `https://www.ventusky.com/pt/tempestades-mapa/cape#p=${this.lat.toFixed(2)};${this.lon.toFixed(2)};6&m=ecmwf_hres`
        : `https://www.ventusky.com/?p=${this.lat.toFixed(2)};${this.lon.toFixed(2)};8`;
    } else if (config.source === 'goes16') {
      externalUrl = `https://www.star.nesdis.noaa.gov/goes/sector.php?sat=G16&sector=ssa`;
    } else if (config.source === 'radar_rs') {
      externalUrl = `https://www.redemet.aer.mil.br/`;
    } else if (config.source === 'rios_pf') {
      externalUrl = `/app/`;
    }

    window.open(externalUrl, '_blank', 'noopener,noreferrer');
  }

  renderLocalRiversCard(panelId, container) {
    container.innerHTML = `
      <div class="local-rivers-card">
        <div class="local-rivers-header">
          <div class="local-rivers-title">
            <span>🌊</span>
            <span>Estações Telemétricas & Nível do Rio Passo Fundo</span>
          </div>
          <div style="display:flex; align-items:center; gap:8px;">
            <span class="situation-live-badge">
              <span class="situation-live-dot"></span>
              <span id="river-live-badge-txt">Plugfield Ao Vivo</span>
            </span>
            <button class="panel-action-btn" id="btn-manual-refresh-rivers" title="Atualizar leituras de telemetria">
              🔄
            </button>
          </div>
        </div>

        <div class="local-station-grid">
          <!-- 4431: Av. Brasil -->
          <div class="local-station-box station-normal" id="station-box-brasil">
            <div class="station-name">📍 Av. Brasil (Largo da Literatura)</div>
            <div class="station-level" id="station-val-brasil">-- <span class="station-unit">m</span></div>
            <div class="station-status-text" id="station-status-brasil">Consultando telemetria...</div>
            <div class="station-updated" id="station-time-brasil">Aguardando dados...</div>
          </div>

          <!-- 4714: Lobo da Costa -->
          <div class="local-station-box station-normal" id="station-box-lobo">
            <div class="station-name">📍 Lobo da Costa (Entre Rios)</div>
            <div class="station-level" id="station-val-lobo">-- <span class="station-unit">m</span></div>
            <div class="station-status-text" id="station-status-lobo">Consultando telemetria...</div>
            <div class="station-updated" id="station-time-lobo">Aguardando dados...</div>
          </div>

          <!-- 4965: Quinto Giongo -->
          <div class="local-station-box station-normal" id="station-box-quinto">
            <div class="station-name">📍 Quinto Giongo (Victor Issler)</div>
            <div class="station-level" id="station-val-quinto">-- <span class="station-unit">m</span></div>
            <div class="station-status-text" id="station-status-quinto">Consultando telemetria...</div>
            <div class="station-updated" id="station-time-quinto">Aguardando dados...</div>
          </div>

          <!-- Pluviômetros / Chuva -->
          <div class="local-station-box station-normal" id="station-box-pluv">
            <div class="station-name">📍 Precipitação Acumulada Hoje</div>
            <div class="station-level" id="station-val-pluv">-- <span class="station-unit">mm</span></div>
            <div class="station-status-text" id="station-status-pluv">Rede Pluviométrica Municipal</div>
            <div class="station-updated" id="station-time-pluv">Plugfield (16 estações)</div>
          </div>
        </div>

        <div class="local-rivers-info-footer">
          <div style="font-size: 11px; font-weight: 700; color: #f8fafc; margin-bottom: 4px; display:flex; align-items:center; gap:6px;">
            <span>ℹ️</span>
            <span>Limiares Oficiais da Defesa Civil Passo Fundo:</span>
          </div>
          <div style="font-size: 10.5px; color: #94a3b8; line-height: 1.4;">
            Normal: até 1,50 m • <strong style="color:#fbbf24;">Atenção: 1,80 m</strong> • <strong style="color:#f97316;">Alerta: 2,50 m</strong> • <strong style="color:#ef4444;">Emergência: 3,00 m</strong>. Atualização contínua via sensores ultrassônicos.
          </div>
        </div>
      </div>
    `;

    const refreshBtn = container.querySelector('#btn-manual-refresh-rivers');
    if (refreshBtn) {
      refreshBtn.addEventListener('click', () => {
        this.updateLocalRiverData();
      });
    }

    // Disparar busca de dados imediatamente
    this.updateLocalRiverData();
  }

  parseRiverLevel(st) {
    if (!st) return null;
    const dash = st.dashboard || {};
    const parse = (v) => {
      if (v == null || v === '') return null;
      const clean = String(v).trim().replace(',', '.');
      const num = parseFloat(clean);
      return (!isNaN(num) && isFinite(num)) ? num : null;
    };

    let lvl = parse(st.riverLevel);
    if (lvl !== null) return lvl;
    lvl = parse(dash.sc);
    if (lvl !== null) return lvl;
    lvl = parse(dash.riverLevel);
    if (lvl !== null) return lvl;
    lvl = parse(dash.levelAdditional);
    if (lvl !== null) return lvl;

    if (dash.lastSensorData && Array.isArray(dash.lastSensorData.sensorDataList)) {
      const scSensor = dash.lastSensorData.sensorDataList.find(s =>
        s.sensorCode === 'sc' || s.sensorId === 380 || (s.sensorName && /n[íi]vel|s[ôo]nico|l[íi]quido/i.test(s.sensorName))
      );
      if (scSensor && scSensor.dataValue != null && scSensor.dataValue !== '') {
        lvl = parse(scSensor.dataValue);
        if (lvl !== null) return lvl;
      }
    }
    return null;
  }

  formatTime(st) {
    if (!st) return 'Hoje';
    const dash = st.dashboard || {};
    const ts = st.lastUpdateTimestamp || dash.lastUpdateTimestamp || (dash.timestamp ? parseInt(dash.timestamp, 10) : null);
    if (ts) {
      const numTs = ts < 10000000000 ? ts * 1000 : ts;
      const dt = new Date(numTs);
      const hh = String(dt.getHours()).padStart(2, '0');
      const mm = String(dt.getMinutes()).padStart(2, '0');
      return `Leitura hoje às ${hh}:${mm}`;
    }
    if (dash.updateDateTime) {
      const dt = new Date(dash.updateDateTime);
      if (!isNaN(dt.getTime())) {
        const hh = String(dt.getHours()).padStart(2, '0');
        const mm = String(dt.getMinutes()).padStart(2, '0');
        return `Leitura hoje às ${hh}:${mm}`;
      }
    }
    return 'Hoje';
  }

  async updateLocalRiverData() {
    try {
      const resp = await fetch('/api/weather/plugfield?action=devices')
        .catch(() => fetch('../api/weather/plugfield?action=devices'))
        .catch(() => null);

      if (!resp || !resp.ok) return;

      const data = await resp.json();
      if (!data || !data.data || !Array.isArray(data.data.stations)) return;

      const stations = data.data.stations;

      // 1. Processar Estações Hidrológicas (4431, 4714, 4965)
      const riverConfigs = [
        { id: 4431, boxId: 'station-box-brasil', valId: 'station-val-brasil', statusId: 'station-status-brasil', timeId: 'station-time-brasil', name: 'Av. Brasil (Largo)' },
        { id: 4714, boxId: 'station-box-lobo', valId: 'station-val-lobo', statusId: 'station-status-lobo', timeId: 'station-time-lobo', name: 'Lobo da Costa' },
        { id: 4965, boxId: 'station-box-quinto', valId: 'station-val-quinto', statusId: 'station-status-quinto', timeId: 'station-time-quinto', name: 'Quinto Giongo' }
      ];

      for (const rc of riverConfigs) {
        let st = stations.find(s => s.id == rc.id || s.deviceId == rc.id);
        let lvl = this.parseRiverLevel(st);

        // Contingência individual se necessário
        if (lvl === null) {
          try {
            const singleResp = await fetch(`/api/weather/plugfield?action=device&deviceId=${rc.id}`);
            if (singleResp && singleResp.ok) {
              const singleData = await singleResp.json();
              if (singleData && singleData.data) {
                st = singleData.data;
                lvl = this.parseRiverLevel(st);
              }
            }
          } catch (e) {}
        }

        if (lvl !== null) {
          const valEl = document.getElementById(rc.valId);
          const boxEl = document.getElementById(rc.boxId);
          const statusEl = document.getElementById(rc.statusId);
          const timeEl = document.getElementById(rc.timeId);

          if (valEl) valEl.innerHTML = `${lvl.toFixed(2).replace('.', ',')} <span class="station-unit">m</span>`;
          if (timeEl) timeEl.textContent = this.formatTime(st);

          if (boxEl && statusEl) {
            boxEl.classList.remove('station-normal', 'station-alert', 'station-emergency');
            if (lvl >= 3.00) {
              boxEl.classList.add('station-emergency');
              statusEl.textContent = '🚨 COTA DE EMERGÊNCIA / TRANSBORDAMENTO';
            } else if (lvl >= 2.50) {
              boxEl.classList.add('station-alert');
              statusEl.textContent = '⚠️ COTA DE ALERTA DE CHEIA';
            } else if (lvl >= 1.80) {
              boxEl.classList.add('station-alert');
              statusEl.textContent = '⚠️ COTA DE ATENÇÃO HIDROLÓGICA';
            } else {
              boxEl.classList.add('station-normal');
              statusEl.textContent = 'Nível Normal de Calha';
            }
          }
        }
      }

      // 2. Processar Rede Pluviométrica (Chuva Máxima Registrada Hoje)
      let maxRain = 0;
      let maxStationName = '';
      stations.forEach(s => {
        const d = s.dashboard || {};
        const r = parseFloat(d.rainDay || d.rain);
        if (!isNaN(r) && r > maxRain) {
          maxRain = r;
          maxStationName = s.name || '';
        }
      });

      const pluvValEl = document.getElementById('station-val-pluv');
      const pluvStatusEl = document.getElementById('station-status-pluv');
      const pluvBoxEl = document.getElementById('station-box-pluv');
      const pluvTimeEl = document.getElementById('station-time-pluv');

      if (pluvValEl && maxRain > 0) {
        pluvValEl.innerHTML = `${maxRain.toFixed(1).replace('.', ',')} <span class="station-unit">mm</span>`;
        if (pluvTimeEl) pluvTimeEl.textContent = `Pico: ${maxStationName.replace(/\(.*?\)/, '').trim()}`;
        if (pluvBoxEl && pluvStatusEl) {
          pluvBoxEl.classList.remove('station-normal', 'station-alert', 'station-emergency');
          if (maxRain >= 50) {
            pluvBoxEl.classList.add('station-alert');
            pluvStatusEl.textContent = '⚠️ Precipitação Severa em Andamento';
          } else if (maxRain >= 25) {
            pluvBoxEl.classList.add('station-alert');
            pluvStatusEl.textContent = 'Chuva Forte Acumulada';
          } else {
            pluvBoxEl.classList.add('station-normal');
            pluvStatusEl.textContent = 'Chuva Fraca / Moderada';
          }
        }
      }

    } catch (e) {
      console.warn('[SituationRoom] Erro ao atualizar telemetria dos rios:', e);
    }
  }

  refreshAllPanels() {
    this.panels.forEach(config => {
      this.loadPanelContent(config.id);
    });
  }
}

// ============================================================
// app.js - Mesures visuelles
// Créatrice : EL FADILI Amal
// ============================================================

// Variables globales
let viewer = null;
let minimap = null;
let fullscreenMap = null;
let currentStationIndex = 0;
let currentPanoramaIndex = 0;
let stationsData = [];
let allPanoramaData = {};
let imageUrls = {};
let stationMarkers = [];
let panoramaMarkers = [];

// Variables pour le système de mesure
let pointCloudData = [];
let spatialIndex = null;
let measureMode = null;
let measurePoints = [];
let distanceType = 'ortho';
let measuredPointsList = [];

// NOUVEAU: Hotspots et lignes de mesure sur le panorama
let measureHotspots = [];
let measureLines = [];
let hotspotIdCounter = 0;

// Position de la station courante
let currentStationPosition = {
    x: 0,
    y: 0,
    z: 0,
    heading: 0
};

// Fonds de carte
const baseMaps = {
    "OpenStreetMap": L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© OpenStreetMap',
        maxZoom: 19
    }),
    "Satellite (Esri)": L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
        attribution: '© Esri',
        maxZoom: 19
    }),
    "Satellite (Google)": L.tileLayer('https://mt1.google.com/vt/lyrs=s&x={x}&y={y}&z={z}', {
        attribution: '© Google',
        maxZoom: 20
    }),
    "Hybrid (Google)": L.tileLayer('https://mt1.google.com/vt/lyrs=y&x={x}&y={y}&z={z}', {
        attribution: '© Google',
        maxZoom: 20
    }),
    "Terrain": L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', {
        attribution: '© OpenTopoMap',
        maxZoom: 17
    }),
    "Plan (CartoDB)": L.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png', {
        attribution: '© CartoDB',
        maxZoom: 19
    })
};

// ============================================================
// INITIALISATION
// ============================================================

function initializeApp(data, urls) {
    stationsData = data.stations;
    allPanoramaData = data.all_data;
    imageUrls = urls;
    
    console.log('🚀 Initialisation de l\'application');
    console.log('📊 Stations:', stationsData.length);
    
    initMinimap();
    initStationsList();
    
    if (stationsData.length > 0) {
        loadStation(0);
    }
    
    initMeasureSystem();
    initEvents();
}

// ============================================================
// CARTE MINIMAP
// ============================================================

function initMinimap() {
    if (stationsData.length === 0) return;
    
    const avgLat = stationsData.reduce((sum, s) => sum + s.lat, 0) / stationsData.length;
    const avgLon = stationsData.reduce((sum, s) => sum + s.lon, 0) / stationsData.length;
    
    minimap = L.map('minimap', {
        center: [avgLat, avgLon],
        zoom: 18,
        layers: [baseMaps["Satellite (Esri)"]]
    });
    
    L.control.layers(baseMaps, null, { position: 'topright' }).addTo(minimap);
    
    const stationsLayer = L.layerGroup();
    const panoramasLayer = L.layerGroup();
    const allPoints = [];
    
    Object.keys(allPanoramaData).forEach(stationId => {
        const panoramas = allPanoramaData[stationId];
        
        panoramas.forEach((pano, panoIndex) => {
            allPoints.push([pano.lat, pano.lon]);
            
            const marker = L.circleMarker([pano.lat, pano.lon], {
                radius: 5,
                fillColor: '#00ff00',
                color: '#006600',
                weight: 1,
                fillOpacity: 0.7
            });
            
            marker.bindTooltip(`${pano.filename}`, { permanent: false, direction: 'top' });
            marker.stationId = stationId;
            marker.panoIndex = panoIndex;
            
            marker.on('click', () => {
                const stationIndex = stationsData.findIndex(s => s.id === stationId);
                if (stationIndex >= 0) {
                    loadStationWithPanorama(stationIndex, panoIndex);
                }
            });
            
            marker.addTo(panoramasLayer);
            panoramaMarkers.push(marker);
        });
    });
    
    stationsData.forEach((station, index) => {
        const marker = L.circleMarker([station.lat, station.lon], {
            radius: 10,
            fillColor: index === 0 ? '#e74c3c' : '#3498db',
            color: '#fff',
            weight: 2,
            fillOpacity: 0.9
        });
        
        marker.bindTooltip(`Station ${station.id} (${station.count} panos)`, { permanent: false });
        marker.on('click', () => loadStation(index));
        marker.addTo(stationsLayer);
        stationMarkers.push(marker);
    });
    
    panoramasLayer.addTo(minimap);
    stationsLayer.addTo(minimap);
    
    const overlays = {
        "📍 Stations": stationsLayer,
        "📷 Points de prise de vue": panoramasLayer
    };
    
    L.control.layers(null, overlays, { position: 'bottomright', collapsed: false }).addTo(minimap);
    
    if (allPoints.length > 0) {
        minimap.fitBounds(L.latLngBounds(allPoints), { padding: [20, 20] });
    }
    
    addTrajectoryLine(minimap);
}

function addTrajectoryLine(map) {
    const trajectoryPoints = [];
    const sortedStations = [...stationsData].sort((a, b) => a.id.localeCompare(b.id));
    
    sortedStations.forEach(station => {
        const panoramas = allPanoramaData[station.id];
        if (panoramas) {
            panoramas.forEach(pano => {
                trajectoryPoints.push([pano.lat, pano.lon]);
            });
        }
    });
    
    if (trajectoryPoints.length > 1) {
        L.polyline(trajectoryPoints, {
            color: '#ff6600',
            weight: 2,
            opacity: 0.6,
            dashArray: '5, 5'
        }).addTo(map);
    }
}

// ============================================================
// LISTE DES STATIONS
// ============================================================

function initStationsList() {
    const container = document.getElementById('stations-container');
    if (!container) return;
    
    container.innerHTML = '';
    
    stationsData.forEach((station, index) => {
        const div = document.createElement('div');
        div.className = 'station-item' + (index === 0 ? ' active' : '');
        div.innerHTML = `
            <span class="station-id">${station.id}</span>
            <span class="station-name">${station.name}</span>
            <span class="station-count">${station.count} pano</span>
        `;
        div.onclick = () => loadStation(index);
        container.appendChild(div);
    });
}

// ============================================================
// CHARGEMENT DES PANORAMAS
// ============================================================

function loadStation(index) {
    loadStationWithPanorama(index, 0);
}

function loadStationWithPanorama(stationIndex, panoramaIndex = 0) {
    if (stationIndex < 0 || stationIndex >= stationsData.length) return;
    
    currentStationIndex = stationIndex;
    currentPanoramaIndex = panoramaIndex;
    const station = stationsData[stationIndex];
    
    // Effacer les mesures visuelles lors du changement de panorama
    clearMeasureVisuals();
    
    stationMarkers.forEach((m, i) => {
        m.setStyle({ fillColor: i === stationIndex ? '#e74c3c' : '#3498db' });
    });
    
    const currentPanoFilename = station.panoramas[panoramaIndex];
    panoramaMarkers.forEach(m => {
        if (m.panoData && m.panoData.filename === currentPanoFilename) {
            m.setStyle({ fillColor: '#ff0000', radius: 8 });
        } else {
            m.setStyle({ fillColor: '#00ff00', radius: 5 });
        }
    });
    
    document.querySelectorAll('.station-item').forEach((el, i) => {
        el.classList.toggle('active', i === stationIndex);
    });
    
    if (station.panoramas.length > panoramaIndex) {
        loadPanorama(station.panoramas[panoramaIndex], station);
    }
    
    const panoData = allPanoramaData[station.id]?.[panoramaIndex];
    if (panoData && minimap) {
        minimap.setView([panoData.lat, panoData.lon], 19);
    }
    
    measurePoints = [];
}

function loadPanorama(filename, station) {
    let imageUrl = imageUrls[filename];
    
    if (!imageUrl) {
        const nameWithoutExt = filename.replace(/\.(jpg|jpeg|png|gif|webp)$/i, '');
        imageUrl = imageUrls[nameWithoutExt] || 
                   imageUrls[filename.toLowerCase()] ||
                   imageUrls[nameWithoutExt.toLowerCase()];
    }
    
    if (!imageUrl) {
        console.error('Image non trouvée:', filename);
        return;
    }
    
    if (viewer) {
        viewer.destroy();
    }
    
    const stationPanoramas = allPanoramaData[station.id];
    const panoData = stationPanoramas?.find(p => p.filename === filename) || station;
    
    updateCurrentStationPosition(panoData);
    
    viewer = pannellum.viewer('panorama', {
        type: 'equirectangular',
        panorama: imageUrl,
        autoLoad: true,
        showControls: true,
        showFullscreenCtrl: true,
        showZoomCtrl: true,
        mouseZoom: true,
        draggable: true,
        compass: true,
        northOffset: panoData.heading || 0,
        hfov: 100,
        minHfov: 30,
        maxHfov: 120,
        friction: 0.15,
        hotSpots: [],
        hotSpotDebug: false
    });
    
    // Attendre que le viewer soit chargé pour réappliquer les mesures
    viewer.on('load', () => {
        console.log('🖼️ Panorama chargé:', filename);
    });
    
    updatePanoramaInfo(filename, station, panoData);
}

function updatePanoramaInfo(filename, station, panoData) {
    const info = document.querySelector('.panorama-info');
    if (info) {
        info.innerHTML = `
            <div><strong>Station:</strong> ${station.id}</div>
            <div><strong>Fichier:</strong> ${filename}</div>
            <div><strong>X:</strong> ${panoData.x?.toFixed(3) || 'N/A'} m</div>
            <div><strong>Y:</strong> ${panoData.y?.toFixed(3) || 'N/A'} m</div>
            <div><strong>Z:</strong> ${panoData.z?.toFixed(3) || 'N/A'} m</div>
            <div><strong>Pano:</strong> ${currentPanoramaIndex + 1}/${station.panoramas.length}</div>
        `;
    }
}

function previousPanorama() {
    const station = stationsData[currentStationIndex];
    if (currentPanoramaIndex > 0) {
        loadStationWithPanorama(currentStationIndex, currentPanoramaIndex - 1);
    } else if (currentStationIndex > 0) {
        const prevStation = stationsData[currentStationIndex - 1];
        loadStationWithPanorama(currentStationIndex - 1, prevStation.panoramas.length - 1);
    }
}

function nextPanorama() {
    const station = stationsData[currentStationIndex];
    if (currentPanoramaIndex < station.panoramas.length - 1) {
        loadStationWithPanorama(currentStationIndex, currentPanoramaIndex + 1);
    } else if (currentStationIndex < stationsData.length - 1) {
        loadStationWithPanorama(currentStationIndex + 1, 0);
    }
}

// ============================================================
// SYSTÈME DE MESURE 3D AVEC VISUALISATION
// ============================================================

function initMeasureSystem() {
    console.log('📏 Initialisation du système de mesure');
    
    if (window.appPointcloudData && window.appPointcloudData.length > 0) {
        pointCloudData = window.appPointcloudData;
        buildSpatialIndex();
        updatePointcloudIndicator(true);
    } else {
        updatePointcloudIndicator(false);
    }
    
    initMeasureEvents();
    createMeasureOverlay();
}

// Créer le conteneur SVG pour les lignes de mesure
function createMeasureOverlay() {
    const container = document.getElementById('panorama');
    if (!container) return;
    
    // Vérifier si l'overlay existe déjà
    if (document.getElementById('measure-overlay')) return;
    
    const overlay = document.createElement('div');
    overlay.id = 'measure-overlay';
    overlay.style.cssText = `
        position: absolute;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        pointer-events: none;
        z-index: 50;
    `;
    
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.id = 'measure-svg';
    svg.style.cssText = `
        width: 100%;
        height: 100%;
    `;
    
    overlay.appendChild(svg);
    container.appendChild(overlay);
}

function updatePointcloudIndicator(loaded) {
    const indicator = document.getElementById('pointcloud-indicator');
    if (!indicator) return;
    
    if (loaded) {
        indicator.className = 'pointcloud-indicator loaded';
        indicator.innerHTML = `
            <span class="indicator-icon">✅</span>
            <span class="indicator-text">Nuage chargé (${pointCloudData.length} pts)</span>
        `;
    } else {
        indicator.className = 'pointcloud-indicator not-loaded';
        indicator.innerHTML = `
            <span class="indicator-icon">⚠️</span>
            <span class="indicator-text">Pas de nuage - Mesures approximatives</span>
        `;
    }
}

function buildSpatialIndex() {
    if (pointCloudData.length === 0) return;
    
    const gridSize = 0.5;
    spatialIndex = new Map();
    
    for (const point of pointCloudData) {
        const key = `${Math.floor(point.x / gridSize)}_${Math.floor(point.y / gridSize)}_${Math.floor(point.z / gridSize)}`;
        if (!spatialIndex.has(key)) {
            spatialIndex.set(key, []);
        }
        spatialIndex.get(key).push(point);
    }
}

function initMeasureEvents() {
    const container = document.getElementById('panorama');
    if (!container) return;
    
    container.addEventListener('click', (event) => {
        if (!measureMode || !viewer) return;
        
        // Ignorer si on clique sur un hotspot existant
        if (event.target.closest('.pnlm-hotspot')) return;
        
        const coords = viewer.mouseEventToCoords(event);
        if (!coords) return;
        
        const [pitch, yaw] = coords;
        const point3D = raycastToPointCloud(yaw, pitch);
        
        if (point3D) {
            handleMeasureClick(point3D, yaw, pitch);
        }
    });
    
    document.getElementById('btn-coordinates')?.addEventListener('click', () => {
        setMeasureMode('coordinates');
    });
    
    document.getElementById('btn-distance')?.addEventListener('click', () => {
        setMeasureMode('distance');
    });
    
    document.getElementById('btn-clear')?.addEventListener('click', clearMeasures);
    document.getElementById('export-measures-btn')?.addEventListener('click', exportMeasures);
    
    document.querySelectorAll('input[name="dist-type"]').forEach(radio => {
        radio.addEventListener('change', (e) => {
            distanceType = e.target.value;
            updateAllDistanceLabels();
        });
    });
}

// ============================================================
// GESTION DES CLICS ET CRÉATION DES POINTS/LIGNES
// ============================================================

function handleMeasureClick(point3D, yaw, pitch) {
    const pointId = ++hotspotIdCounter;
    
    const pointInfo = {
        id: pointId,
        x: point3D.x,
        y: point3D.y,
        z: point3D.z,
        distance: point3D.distance,
        yaw: yaw,
        pitch: pitch,
        estimated: point3D.estimated || false,
        timestamp: new Date().toISOString(),
        stationId: stationsData[currentStationIndex]?.id || 'unknown'
    };
    
    if (measureMode === 'coordinates') {
        // Ajouter un point visuel
        addMeasurePoint(pointInfo);
        displayCoordinates(pointInfo);
        addPointToList(pointInfo);
        measuredPointsList.push(pointInfo);
        
    } else if (measureMode === 'distance') {
        measurePoints.push(pointInfo);
        addMeasurePoint(pointInfo);
        addPointToList(pointInfo);
        measuredPointsList.push(pointInfo);
        
        if (measurePoints.length === 1) {
            updateMeasureResults('📏 Cliquez sur le deuxième point');
        } else if (measurePoints.length === 2) {
            // Créer la ligne entre les deux points
            const p1 = measurePoints[0];
            const p2 = measurePoints[1];
            
            addMeasureLine(p1, p2);
            displayDistance(p1, p2);
            
            measurePoints = [];
        }
    }
}

// Ajouter un point visuel sur le panorama
function addMeasurePoint(pointInfo) {
    if (!viewer) return;
    
    const pointNumber = measureHotspots.length + 1;
    const color = pointInfo.estimated ? '#FFA500' : '#00FF00'; // Orange si estimé, vert si exact
    
    // Créer le hotspot Pannellum
    const hotspotConfig = {
        id: `measure-point-${pointInfo.id}`,
        pitch: pointInfo.pitch,
        yaw: pointInfo.yaw,
        type: 'custom',
        cssClass: 'measure-hotspot',
        createTooltipFunc: (hotSpotDiv) => {
            hotSpotDiv.innerHTML = `
                <div class="measure-point" style="background-color: ${color};">
                    <span class="point-number">${pointNumber}</span>
                </div>
                <div class="measure-point-label">
                    P${pointNumber}<br>
                    <small>X: ${pointInfo.x.toFixed(2)}</small><br>
                    <small>Y: ${pointInfo.y.toFixed(2)}</small><br>
                    <small>Z: ${pointInfo.z.toFixed(2)}</small>
                </div>
            `;
        },
        createTooltipArgs: pointInfo
    };
    
    viewer.addHotSpot(hotspotConfig);
    
    measureHotspots.push({
        id: hotspotConfig.id,
        pointInfo: pointInfo,
        number: pointNumber
    });
    
    // Injecter les styles si pas encore fait
    injectMeasureStyles();
}

// Ajouter une ligne de mesure entre deux points
function addMeasureLine(p1, p2) {
    // Calculer les distances
    const dist3D = Math.sqrt((p2.x - p1.x) ** 2 + (p2.y - p1.y) ** 2 + (p2.z - p1.z) ** 2);
    const distHoriz = Math.sqrt((p2.x - p1.x) ** 2 + (p2.y - p1.y) ** 2);
    const deltaZ = p2.z - p1.z;
    
    const lineId = `line-${p1.id}-${p2.id}`;
    
    // Stocker les infos de la ligne
    measureLines.push({
        id: lineId,
        p1: p1,
        p2: p2,
        dist3D: dist3D,
        distHoriz: distHoriz,
        deltaZ: deltaZ
    });
    
    // Mettre à jour l'affichage des lignes
    updateMeasureLines();
    
    // Ajouter un hotspot au milieu pour afficher la distance
    const midYaw = (p1.yaw + p2.yaw) / 2;
    const midPitch = (p1.pitch + p2.pitch) / 2;
    
    const displayDist = distanceType === 'incline' ? dist3D : distHoriz;
    const distLabel = distanceType === 'incline' ? '3D' : 'H';
    
    const labelConfig = {
        id: `distance-label-${lineId}`,
        pitch: midPitch,
        yaw: midYaw,
        type: 'custom',
        cssClass: 'distance-label-hotspot',
        createTooltipFunc: (div) => {
            div.innerHTML = `
                <div class="distance-label-box" data-line-id="${lineId}">
                    <span class="distance-value">${displayDist.toFixed(3)} m</span>
                    <span class="distance-type-indicator">${distLabel}</span>
                </div>
            `;
        }
    };
    
    viewer.addHotSpot(labelConfig);
}

// Mettre à jour l'affichage des lignes SVG
function updateMeasureLines() {
    const svg = document.getElementById('measure-svg');
    if (!svg || !viewer) return;
    
    // Effacer les anciennes lignes
    svg.innerHTML = '';
    
    const container = document.getElementById('panorama');
    const rect = container.getBoundingClientRect();
    
    measureLines.forEach(line => {
        // Convertir les coordonnées yaw/pitch en pixels
        const pos1 = getScreenPosition(line.p1.yaw, line.p1.pitch, rect);
        const pos2 = getScreenPosition(line.p2.yaw, line.p2.pitch, rect);
        
        if (pos1 && pos2) {
            // Créer la ligne
            const svgLine = document.createElementNS('http://www.w3.org/2000/svg', 'line');
            svgLine.setAttribute('x1', pos1.x);
            svgLine.setAttribute('y1', pos1.y);
            svgLine.setAttribute('x2', pos2.x);
            svgLine.setAttribute('y2', pos2.y);
            svgLine.setAttribute('stroke', '#00BFFF');
            svgLine.setAttribute('stroke-width', '3');
            svgLine.setAttribute('stroke-linecap', 'round');
            
            // Ajouter une ombre pour meilleure visibilité
            const shadow = document.createElementNS('http://www.w3.org/2000/svg', 'line');
            shadow.setAttribute('x1', pos1.x);
            shadow.setAttribute('y1', pos1.y);
            shadow.setAttribute('x2', pos2.x);
            shadow.setAttribute('y2', pos2.y);
            shadow.setAttribute('stroke', 'rgba(0,0,0,0.5)');
            shadow.setAttribute('stroke-width', '5');
            shadow.setAttribute('stroke-linecap', 'round');
            
            svg.appendChild(shadow);
            svg.appendChild(svgLine);
        }
    });
}

// Obtenir la position écran d'un point yaw/pitch
function getScreenPosition(yaw, pitch, containerRect) {
    if (!viewer) return null;
    
    try {
        // Utiliser l'API Pannellum pour convertir
        const hfov = viewer.getHfov();
        const vfov = hfov * containerRect.height / containerRect.width;
        
        const viewerYaw = viewer.getYaw();
        const viewerPitch = viewer.getPitch();
        
        // Calculer la différence d'angle
        let deltaYaw = yaw - viewerYaw;
        
        // Normaliser deltaYaw entre -180 et 180
        while (deltaYaw > 180) deltaYaw -= 360;
        while (deltaYaw < -180) deltaYaw += 360;
        
        const deltaPitch = pitch - viewerPitch;
        
        // Vérifier si le point est visible
        if (Math.abs(deltaYaw) > hfov / 2 + 10 || Math.abs(deltaPitch) > vfov / 2 + 10) {
            return null;
        }
        
        // Convertir en position pixel
        const x = containerRect.width / 2 + (deltaYaw / hfov) * containerRect.width;
        const y = containerRect.height / 2 - (deltaPitch / vfov) * containerRect.height;
        
        return { x, y };
    } catch (e) {
        return null;
    }
}

// Mettre à jour les lignes lors du déplacement de la vue
function setupLineUpdater() {
    if (!viewer) return;
    
    // Mettre à jour les lignes quand la vue change
    const updateLines = () => {
        updateMeasureLines();
    };
    
    // Écouter les changements de vue
    setInterval(updateLines, 50);
}

// Mettre à jour tous les labels de distance (quand on change le type)
function updateAllDistanceLabels() {
    measureLines.forEach(line => {
        const displayDist = distanceType === 'incline' ? line.dist3D : line.distHoriz;
        const distLabel = distanceType === 'incline' ? '3D' : 'H';
        
        const labelBox = document.querySelector(`.distance-label-box[data-line-id="${line.id}"]`);
        if (labelBox) {
            labelBox.querySelector('.distance-value').textContent = `${displayDist.toFixed(3)} m`;
            labelBox.querySelector('.distance-type-indicator').textContent = distLabel;
        }
    });
}

// Effacer les visualisations de mesure
function clearMeasureVisuals() {
    // Supprimer les hotspots
    measureHotspots.forEach(hs => {
        try {
            if (viewer) viewer.removeHotSpot(hs.id);
        } catch (e) {}
    });
    
    // Supprimer les labels de distance
    measureLines.forEach(line => {
        try {
            if (viewer) viewer.removeHotSpot(`distance-label-${line.id}`);
        } catch (e) {}
    });
    
    measureHotspots = [];
    measureLines = [];
    
    // Effacer le SVG
    const svg = document.getElementById('measure-svg');
    if (svg) svg.innerHTML = '';
}

// Injecter les styles CSS pour les points de mesure
function injectMeasureStyles() {
    if (document.getElementById('measure-hotspot-styles')) return;
    
    const style = document.createElement('style');
    style.id = 'measure-hotspot-styles';
    style.textContent = `
        .measure-hotspot {
            cursor: pointer;
            z-index: 100;
        }
        
        .measure-point {
            width: 24px;
            height: 24px;
            border-radius: 50%;
            border: 3px solid white;
            box-shadow: 0 2px 8px rgba(0,0,0,0.5), inset 0 0 8px rgba(255,255,255,0.3);
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 12px;
            font-weight: bold;
            color: white;
            text-shadow: 0 1px 2px rgba(0,0,0,0.8);
            transform: translate(-50%, -50%);
            transition: transform 0.2s;
        }
        
        .measure-point:hover {
            transform: translate(-50%, -50%) scale(1.2);
        }
        
        .measure-point-label {
            position: absolute;
            left: 20px;
            top: -10px;
            background: rgba(0,0,0,0.85);
            color: white;
            padding: 6px 10px;
            border-radius: 6px;
            font-size: 11px;
            white-space: nowrap;
            pointer-events: none;
            opacity: 0;
            transition: opacity 0.2s;
            border: 1px solid rgba(255,255,255,0.2);
            box-shadow: 0 2px 10px rgba(0,0,0,0.3);
        }
        
        .measure-hotspot:hover .measure-point-label {
            opacity: 1;
        }
        
        .point-number {
            font-size: 11px;
        }
        
        .distance-label-hotspot {
            pointer-events: none;
        }
        
        .distance-label-box {
            background: linear-gradient(135deg, #0088ff, #0066cc);
            color: white;
            padding: 6px 12px;
            border-radius: 6px;
            font-size: 13px;
            font-weight: bold;
            white-space: nowrap;
            transform: translate(-50%, -50%);
            box-shadow: 0 2px 10px rgba(0,0,0,0.4);
            border: 2px solid white;
            display: flex;
            align-items: center;
            gap: 6px;
        }
        
        .distance-value {
            font-family: 'Consolas', 'Monaco', monospace;
        }
        
        .distance-type-indicator {
            background: rgba(255,255,255,0.2);
            padding: 2px 6px;
            border-radius: 3px;
            font-size: 10px;
        }
    `;
    
    document.head.appendChild(style);
}

// ============================================================
// RAYCASTING ET CALCULS
// ============================================================

function updateCurrentStationPosition(data) {
    if (data.x !== undefined && data.y !== undefined) {
        currentStationPosition = {
            x: data.x,
            y: data.y,
            z: data.z || data.altitude || 0,
            heading: data.heading || 0
        };
    } else if (data.lat !== undefined && data.lon !== undefined) {
        const lambert = wgs84ToLambertCC43(data.lat, data.lon);
        currentStationPosition = {
            x: lambert.x,
            y: lambert.y,
            z: data.altitude || data.z || 0,
            heading: data.heading || 0
        };
    }
    
    console.log('📍 Position station:', currentStationPosition.x.toFixed(3), currentStationPosition.y.toFixed(3), currentStationPosition.z.toFixed(3));
}

function anglesToDirection(yaw, pitch) {
    const adjustedYaw = yaw + currentStationPosition.heading;
    const yawRad = (adjustedYaw * Math.PI) / 180;
    const pitchRad = (pitch * Math.PI) / 180;
    
    return {
        dx: Math.cos(pitchRad) * Math.sin(yawRad),
        dy: Math.cos(pitchRad) * Math.cos(yawRad),
        dz: Math.sin(pitchRad)
    };
}

function raycastToPointCloud(yaw, pitch) {
    const direction = anglesToDirection(yaw, pitch);
    const origin = currentStationPosition;
    
    if (pointCloudData.length === 0 || !spatialIndex) {
        return estimatePointWithoutCloud(yaw, pitch, direction, origin);
    }
    
    const maxDistance = 100;
    const step = 0.1;
    const tolerance = 0.3;
    
    let bestPoint = null;
    let bestDistance = Infinity;
    
    for (let t = 0.5; t < maxDistance; t += step) {
        const testX = origin.x + direction.dx * t;
        const testY = origin.y + direction.dy * t;
        const testZ = origin.z + direction.dz * t;
        
        const gridSize = 0.5;
        const gx = Math.floor(testX / gridSize);
        const gy = Math.floor(testY / gridSize);
        const gz = Math.floor(testZ / gridSize);
        
        for (let dx = -1; dx <= 1; dx++) {
            for (let dy = -1; dy <= 1; dy++) {
                for (let dz = -1; dz <= 1; dz++) {
                    const key = `${gx + dx}_${gy + dy}_${gz + dz}`;
                    const cellPoints = spatialIndex.get(key);
                    
                    if (!cellPoints) continue;
                    
                    for (const p of cellPoints) {
                        const dist = Math.sqrt(
                            (p.x - testX) ** 2 + 
                            (p.y - testY) ** 2 + 
                            (p.z - testZ) ** 2
                        );
                        
                        if (dist < tolerance && dist < bestDistance) {
                            bestDistance = dist;
                            bestPoint = { x: p.x, y: p.y, z: p.z, distance: t, estimated: false };
                        }
                    }
                }
            }
        }
        
        if (bestPoint && bestDistance < tolerance * 0.5) break;
    }
    
    return bestPoint || estimatePointWithoutCloud(yaw, pitch, direction, origin);
}

function estimatePointWithoutCloud(yaw, pitch, direction, origin) {
    if (!direction) direction = anglesToDirection(yaw, pitch);
    if (!origin) origin = currentStationPosition;
    
    let defaultDistance = 5.0;
    if (Math.abs(pitch) > 30) defaultDistance = 3.0;
    else if (Math.abs(pitch) < 10) defaultDistance = 8.0;
    
    return {
        x: origin.x + direction.dx * defaultDistance,
        y: origin.y + direction.dy * defaultDistance,
        z: origin.z + direction.dz * defaultDistance,
        distance: defaultDistance,
        estimated: true
    };
}

// ============================================================
// INTERFACE UTILISATEUR
// ============================================================

function setMeasureMode(mode) {
    measureMode = mode;
    measurePoints = [];
    
    document.querySelectorAll('.measure-btn').forEach(btn => btn.classList.remove('active'));
    
    const container = document.getElementById('panorama');
    
    if (mode === 'coordinates') {
        document.getElementById('btn-coordinates')?.classList.add('active');
        document.getElementById('distance-type').style.display = 'none';
        updateMeasureResults('📍 Cliquez pour obtenir les coordonnées');
        if (container) container.style.cursor = 'crosshair';
    } else if (mode === 'distance') {
        document.getElementById('btn-distance')?.classList.add('active');
        document.getElementById('distance-type').style.display = 'block';
        updateMeasureResults('📏 Cliquez sur le premier point');
        if (container) container.style.cursor = 'crosshair';
    } else {
        if (container) container.style.cursor = 'grab';
    }
}

function displayCoordinates(point) {
    const resultsDiv = document.getElementById('measure-results');
    if (!resultsDiv) return;
    
    const warning = point.estimated ? 
        '<div class="measure-warning">⚠️ Estimation</div>' : 
        '<div class="measure-success">✅ Exact</div>';
    
    resultsDiv.innerHTML = `
        <div class="coord-result">
            <h5>📍 Coordonnées Lambert CC43</h5>
            ${warning}
            <table class="coord-table">
                <tr><td>X (Est)</td><td><strong>${point.x.toFixed(3)} m</strong></td></tr>
                <tr><td>Y (Nord)</td><td><strong>${point.y.toFixed(3)} m</strong></td></tr>
                <tr><td>Z (Alt)</td><td><strong>${point.z.toFixed(3)} m</strong></td></tr>
            </table>
        </div>
    `;
    resultsDiv.classList.remove('empty');
}

function displayDistance(p1, p2) {
    const resultsDiv = document.getElementById('measure-results');
    if (!resultsDiv) return;
    
    const dist3D = Math.sqrt((p2.x - p1.x) ** 2 + (p2.y - p1.y) ** 2 + (p2.z - p1.z) ** 2);
    const distHoriz = Math.sqrt((p2.x - p1.x) ** 2 + (p2.y - p1.y) ** 2);
    const deltaZ = p2.z - p1.z;
    const slope = distHoriz > 0 ? (Math.abs(deltaZ) / distHoriz) * 100 : 0;
    
    const warning = (p1.estimated || p2.estimated) ? 
        '<div class="measure-warning">⚠️ Approximatif</div>' : 
        '<div class="measure-success">✅ Exact</div>';
    
    resultsDiv.innerHTML = `
        <div class="distance-result">
            <h5>📏 Distance</h5>
            ${warning}
            <table class="coord-table">
                <tr class="${distanceType === 'incline' ? 'highlight' : ''}">
                    <td>Distance 3D</td><td><strong>${dist3D.toFixed(3)} m</strong></td>
                </tr>
                <tr class="${distanceType === 'ortho' ? 'highlight' : ''}">
                    <td>Dist. horiz.</td><td><strong>${distHoriz.toFixed(3)} m</strong></td>
                </tr>
                <tr><td>ΔZ</td><td>${deltaZ >= 0 ? '+' : ''}${deltaZ.toFixed(3)} m</td></tr>
                <tr><td>Pente</td><td>${slope.toFixed(1)} %</td></tr>
            </table>
        </div>
    `;
    resultsDiv.classList.remove('empty');
}

function addPointToList(point) {
    const listDiv = document.getElementById('points-list');
    if (!listDiv) return;
    
    const defaultMsg = listDiv.querySelector('div[style*="color: #999"]');
    if (defaultMsg) listDiv.innerHTML = '';
    
    const pointEl = document.createElement('div');
    pointEl.className = 'point-item';
    pointEl.dataset.id = point.id;
    
    const color = point.estimated ? '#FFA500' : '#00FF00';
    
    pointEl.innerHTML = `
        <span class="point-label" style="background-color: ${color};">P${listDiv.children.length + 1}</span>
        <span class="point-coords">
            X: ${point.x.toFixed(2)}<br>
            Y: ${point.y.toFixed(2)}<br>
            Z: ${point.z.toFixed(2)}
        </span>
        <button class="point-delete" onclick="deletePoint(${point.id})" title="Supprimer">×</button>
    `;
    
    listDiv.appendChild(pointEl);
}

function deletePoint(id) {
    // Supprimer de la liste visuelle
    const el = document.querySelector(`.point-item[data-id="${id}"]`);
    if (el) el.remove();
    
    // Supprimer des données
    measuredPointsList = measuredPointsList.filter(p => p.id !== id);
    
    // Supprimer le hotspot
    try {
        if (viewer) viewer.removeHotSpot(`measure-point-${id}`);
    } catch (e) {}
    
    measureHotspots = measureHotspots.filter(h => h.pointInfo.id !== id);
    
    // Supprimer les lignes associées
    const linesToRemove = measureLines.filter(l => l.p1.id === id || l.p2.id === id);
    linesToRemove.forEach(line => {
        try {
            if (viewer) viewer.removeHotSpot(`distance-label-${line.id}`);
        } catch (e) {}
    });
    measureLines = measureLines.filter(l => l.p1.id !== id && l.p2.id !== id);
    
    updateMeasureLines();
    
    // Renuméroter
    document.querySelectorAll('.point-item').forEach((el, i) => {
        el.querySelector('.point-label').textContent = `P${i + 1}`;
    });
    
    if (document.getElementById('points-list').children.length === 0) {
        document.getElementById('points-list').innerHTML = '<div style="color: #999; font-size: 12px; padding: 8px;">Aucun point</div>';
    }
}

function clearMeasures() {
    clearMeasureVisuals();
    measurePoints = [];
    measuredPointsList = [];
    hotspotIdCounter = 0;
    
    const listDiv = document.getElementById('points-list');
    if (listDiv) {
        listDiv.innerHTML = '<div style="color: #999; font-size: 12px; padding: 8px;">Aucun point</div>';
    }
    
    updateMeasureResults('');
    setMeasureMode(null);
}

function updateMeasureResults(message) {
    const resultsDiv = document.getElementById('measure-results');
    if (!resultsDiv) return;
    
    resultsDiv.innerHTML = message ? 
        `<div style="color: #666; font-size: 12px;">${message}</div>` :
        '<div style="color: #999; font-size: 12px;">Cliquez pour mesurer</div>';
    resultsDiv.classList.add('empty');
}

function exportMeasures() {
    if (measuredPointsList.length === 0) {
        alert('Aucun point à exporter');
        return;
    }
    
    const headers = ['Point', 'X', 'Y', 'Z', 'Distance', 'Station', 'Estimé'];
    const rows = measuredPointsList.map((p, i) => [
        `P${i + 1}`,
        p.x.toFixed(4),
        p.y.toFixed(4),
        p.z.toFixed(4),
        p.distance.toFixed(3),
        p.stationId,
        p.estimated ? 'Oui' : 'Non'
    ]);
    
    // Ajouter les distances
    if (measureLines.length > 0) {
        rows.push([]);
        rows.push(['--- DISTANCES ---']);
        rows.push(['De', 'Vers', 'Dist 3D', 'Dist Horiz', 'Delta Z']);
        measureLines.forEach(line => {
            const p1Num = measureHotspots.find(h => h.pointInfo.id === line.p1.id)?.number || '?';
            const p2Num = measureHotspots.find(h => h.pointInfo.id === line.p2.id)?.number || '?';
            rows.push([`P${p1Num}`, `P${p2Num}`, line.dist3D.toFixed(4), line.distHoriz.toFixed(4), line.deltaZ.toFixed(4)]);
        });
    }
    
    const csv = [headers.join(';'), ...rows.map(r => r.join(';'))].join('\n');
    
    const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `mesures_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
}

function toggleMeasurePanel() {
    const panel = document.querySelector('.measure-content');
    const btn = document.querySelector('.measure-collapse');
    
    if (panel.style.display === 'none') {
        panel.style.display = 'block';
        btn.textContent = '−';
    } else {
        panel.style.display = 'none';
        btn.textContent = '+';
    }
}

// ============================================================
// CONVERSION COORDONNÉES
// ============================================================

function wgs84ToLambertCC43(lat, lon) {
    const n = 0.7289686274, c = 4311679.0, xs = 1700000.0, ys = 3200000.0;
    const lon0 = 3.0, lat0 = 43.0, e = 0.0818191910428;
    
    const latRad = lat * Math.PI / 180;
    const lonRad = lon * Math.PI / 180;
    
    const sinLat = Math.sin(latRad);
    const L = Math.log(Math.tan(Math.PI / 4 + latRad / 2) * Math.pow((1 - e * sinLat) / (1 + e * sinLat), e / 2));
    const sinLat0 = Math.sin(lat0 * Math.PI / 180);
    const L0 = Math.log(Math.tan(Math.PI / 4 + lat0 * Math.PI / 360) * Math.pow((1 - e * sinLat0) / (1 + e * sinLat0), e / 2));
    
    const gamma = n * (lonRad - lon0 * Math.PI / 180);
    const R = c * Math.exp(-n * L);
    const R0 = c * Math.exp(-n * L0);
    
    return { x: xs + R * Math.sin(gamma), y: ys + R0 - R * Math.cos(gamma) };
}

// ============================================================
// ÉVÉNEMENTS
// ============================================================

function initEvents() {
    document.getElementById('fullscreen-map-btn')?.addEventListener('click', openFullscreenMap);
    document.getElementById('close-map-modal')?.addEventListener('click', closeFullscreenMap);
    
    document.getElementById('view-panorama')?.addEventListener('click', () => {
        document.getElementById('panorama').style.display = 'block';
        document.getElementById('pointcloud-viewer').style.display = 'none';
        document.getElementById('view-panorama').classList.add('active');
        document.getElementById('view-pointcloud').classList.remove('active');
    });
    
    document.getElementById('view-pointcloud')?.addEventListener('click', () => {
        document.getElementById('panorama').style.display = 'none';
        document.getElementById('pointcloud-viewer').style.display = 'block';
        document.getElementById('view-panorama').classList.remove('active');
        document.getElementById('view-pointcloud').classList.add('active');
    });
    
    document.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowLeft') previousPanorama();
        if (e.key === 'ArrowRight') nextPanorama();
        if (e.key === 'Escape') setMeasureMode(null);
    });
    
    // Mettre à jour les lignes périodiquement
    setInterval(() => {
        if (measureLines.length > 0) {
            updateMeasureLines();
        }
    }, 50);
}

function openFullscreenMap() {
    const modal = document.getElementById('map-modal');
    if (!modal) return;
    modal.style.display = 'flex';
    
    if (!fullscreenMap) {
        const avgLat = stationsData.reduce((sum, s) => sum + s.lat, 0) / stationsData.length;
        const avgLon = stationsData.reduce((sum, s) => sum + s.lon, 0) / stationsData.length;
        
        fullscreenMap = L.map('fullscreen-map', {
            center: [avgLat, avgLon],
            zoom: 20,
            layers: [L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}')]
        });
        
        L.control.layers(baseMaps).addTo(fullscreenMap);
        
        const allPoints = [];
        Object.keys(allPanoramaData).forEach(stationId => {
            allPanoramaData[stationId].forEach((pano, idx) => {
                allPoints.push([pano.lat, pano.lon]);
                L.circleMarker([pano.lat, pano.lon], {
                    radius: 6, fillColor: '#00ff00', color: '#006600', weight: 1, fillOpacity: 0.8
                }).addTo(fullscreenMap).bindTooltip(pano.filename).on('click', () => {
                    const si = stationsData.findIndex(s => s.id === stationId);
                    if (si >= 0) { loadStationWithPanorama(si, idx); closeFullscreenMap(); }
                });
            });
        });
        
        stationsData.forEach((station, index) => {
            L.circleMarker([station.lat, station.lon], {
                radius: 12, fillColor: '#3498db', color: '#fff', weight: 2, fillOpacity: 0.9
            }).addTo(fullscreenMap).bindTooltip(`Station ${station.id}`).on('click', () => {
                loadStation(index); closeFullscreenMap();
            });
        });
        
        addTrajectoryLine(fullscreenMap);
        if (allPoints.length > 0) fullscreenMap.fitBounds(L.latLngBounds(allPoints), { padding: [50, 50] });
    }
    
    setTimeout(() => fullscreenMap.invalidateSize(), 100);
}

function closeFullscreenMap() {
    document.getElementById('map-modal').style.display = 'none';
}

// Exposer les fonctions
window.previousPanorama = previousPanorama;
window.nextPanorama = nextPanorama;
window.toggleMeasurePanel = toggleMeasurePanel;
window.deletePoint = deletePoint;
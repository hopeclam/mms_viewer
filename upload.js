// ============================================================
// upload.js
// Créatrice : EL FADILI Amal
// ============================================================

let uploadedData = {
    csv: null,
    images: [],
    pointcloud: null
};

const csvUpload = document.getElementById('csv-upload');
const imagesUpload = document.getElementById('images-upload');
const pointcloudUpload = document.getElementById('pointcloud-upload');
const generateBtn = document.getElementById('generate-btn');
const reloadBtn = document.getElementById('reload-btn');

const csvStatus = document.getElementById('csv-status');
const imagesStatus = document.getElementById('images-status');
const pointcloudStatus = document.getElementById('pointcloud-status');

// Upload CSV/Excel
csvUpload.addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    
    csvStatus.textContent = '⏳ Lecture du fichier...';
    csvStatus.className = 'status';
    
    try {
        const data = await readExcelCSV(file);
        uploadedData.csv = data;
        csvStatus.textContent = `✅ ${data.length} lignes chargées`;
        csvStatus.className = 'status success';
        
        console.log('📋 Colonnes détectées:', Object.keys(data[0]));
        console.log('📋 Première ligne:', data[0]);
        
        checkAllUploaded();
    } catch (error) {
        csvStatus.textContent = `❌ Erreur: ${error.message}`;
        csvStatus.className = 'status error';
        console.error('Erreur CSV:', error);
    }
});

// Upload Images
imagesUpload.addEventListener('change', (e) => {
    const files = Array.from(e.target.files);
    if (files.length === 0) return;
    
    imagesStatus.textContent = `⏳ Chargement de ${files.length} images...`;
    imagesStatus.className = 'status';
    
    uploadedData.images = files;
    
    imagesStatus.textContent = `✅ ${files.length} images chargées`;
    imagesStatus.className = 'status success';
    checkAllUploaded();
});

// Upload Nuage de points
pointcloudUpload.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    
    pointcloudStatus.textContent = `⏳ Chargement ${file.name}...`;
    pointcloudStatus.className = 'status';
    
    uploadedData.pointcloud = file;
    
    pointcloudStatus.textContent = `✅ ${file.name} chargé (${(file.size / 1024 / 1024).toFixed(2)} MB)`;
    pointcloudStatus.className = 'status success';
});

function checkAllUploaded() {
    if (uploadedData.csv && uploadedData.images.length > 0) {
        generateBtn.disabled = false;
    }
}

generateBtn.addEventListener('click', () => {
    generatePlatform();
});

if (reloadBtn) {
    reloadBtn.addEventListener('click', () => {
        document.getElementById('main-app').style.display = 'none';
        document.getElementById('upload-screen').style.display = 'flex';
        uploadedData = { csv: null, images: [], pointcloud: null };
        generateBtn.disabled = true;
        
        csvStatus.textContent = '';
        csvStatus.className = 'status';
        imagesStatus.textContent = '';
        imagesStatus.className = 'status';
        pointcloudStatus.textContent = '';
        pointcloudStatus.className = 'status';
        
        csvUpload.value = '';
        imagesUpload.value = '';
        pointcloudUpload.value = '';
    });
}

async function readExcelCSV(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        
        reader.onload = (e) => {
            try {
                const data = new Uint8Array(e.target.result);
                const workbook = XLSX.read(data, { type: 'array' });
                const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
                const jsonData = XLSX.utils.sheet_to_json(firstSheet);
                
                if (jsonData.length === 0) {
                    reject(new Error('Fichier vide'));
                    return;
                }
                
                console.log('📊 Données brutes:', jsonData.slice(0, 3));
                resolve(jsonData);
            } catch (error) {
                reject(new Error('Erreur de lecture: ' + error.message));
            }
        };
        
        reader.onerror = () => reject(new Error('Erreur de lecture du fichier'));
        reader.readAsArrayBuffer(file);
    });
}

function normalizeFileName(filename) {
    if (!filename) return '';
    return filename.replace(/\.(jpg|jpeg|png|gif|webp)$/i, '').toLowerCase().trim();
}

async function generatePlatform() {
    showLoading('🚀 Génération de la plateforme...');
    
    try {
        const stationsData = processCSVData(uploadedData.csv);
        
        if (stationsData.stations.length === 0) {
            throw new Error('Aucune station valide trouvée dans le fichier');
        }
        
        console.log('✅ Stations générées:', stationsData.stations.length);
        
        const imageUrls = {};
        
        uploadedData.images.forEach(file => {
            const url = URL.createObjectURL(file);
            const originalName = file.name;
            const nameWithoutExt = originalName.replace(/\.(jpg|jpeg|png|gif|webp)$/i, '');
            const normalizedName = normalizeFileName(originalName);
            
            imageUrls[originalName] = url;
            imageUrls[nameWithoutExt] = url;
            imageUrls[normalizedName] = url;
            imageUrls[originalName.toLowerCase()] = url;
        });
        
        window.appStationsData = stationsData;
        window.appImageUrls = imageUrls;
        
        if (uploadedData.pointcloud) {
            showLoading('☁️ Chargement du nuage de points...');
            const pcUrl = URL.createObjectURL(uploadedData.pointcloud);
            window.appPointcloudUrl = pcUrl;
            window.appPointcloudName = uploadedData.pointcloud.name;
            
            try {
                const pointCloudData = await parsePointCloudFile(uploadedData.pointcloud);
                window.appPointcloudData = pointCloudData;
                console.log(`☁️ ${pointCloudData.length} points chargés`);
            } catch (err) {
                console.warn('Erreur parsing nuage de points:', err);
            }
        }
        
        document.getElementById('upload-screen').style.display = 'none';
        document.getElementById('main-app').style.display = 'flex';
        
        setTimeout(() => {
            initializeApp(stationsData, imageUrls);
            hideLoading();
        }, 500);
        
    } catch (error) {
        hideLoading();
        alert('Erreur lors de la génération: ' + error.message);
        console.error(error);
    }
}

async function parsePointCloudFile(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        
        reader.onload = (e) => {
            try {
                const text = e.target.result;
                const extension = file.name.split('.').pop().toLowerCase();
                let points = [];
                
                switch(extension) {
                    case 'xyz':
                    case 'pts':
                        points = parseXYZ(text);
                        break;
                    case 'ply':
                        points = parsePLY(text);
                        break;
                    default:
                        reject(new Error('Format non supporté: ' + extension));
                        return;
                }
                
                resolve(points);
            } catch (error) {
                reject(error);
            }
        };
        
        reader.onerror = () => reject(new Error('Erreur de lecture'));
        reader.readAsText(file);
    });
}

function parseXYZ(text) {
    const lines = text.trim().split('\n');
    const points = [];
    
    for (const line of lines) {
        const parts = line.trim().split(/\s+/);
        if (parts.length >= 3) {
            const x = parseFloat(parts[0]);
            const y = parseFloat(parts[1]);
            const z = parseFloat(parts[2]);
            
            if (!isNaN(x) && !isNaN(y) && !isNaN(z)) {
                points.push({ x, y, z });
            }
        }
    }
    
    return points;
}

function parsePLY(text) {
    const lines = text.split('\n');
    const points = [];
    let headerEnded = false;
    let vertexCount = 0;
    
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trim();
        
        if (!headerEnded) {
            if (line.startsWith('element vertex')) {
                vertexCount = parseInt(line.split(' ')[2]);
            }
            if (line === 'end_header') {
                headerEnded = true;
            }
            continue;
        }
        
        const parts = line.split(/\s+/);
        if (parts.length >= 3) {
            const x = parseFloat(parts[0]);
            const y = parseFloat(parts[1]);
            const z = parseFloat(parts[2]);
            
            if (!isNaN(x) && !isNaN(y) && !isNaN(z)) {
                points.push({ x, y, z });
            }
        }
        
        if (points.length >= vertexCount) break;
    }
    
    return points;
}

// ============================================================
// TRAITEMENT DES DONNÉES CSV - UTILISE projectedX/Y/Z
// ============================================================

function processCSVData(csvData) {
    const stations = {};
    
    const allColumns = Object.keys(csvData[0]);
    console.log('📋 Toutes les colonnes:', allColumns);
    
    // Détecter les colonnes
    const columnMapping = detectColumns(allColumns);
    console.log('🔍 Mapping des colonnes:', columnMapping);
    
    if (!columnMapping.filename) {
        throw new Error('Colonne file_name non trouvée. Colonnes: ' + allColumns.join(', '));
    }
    
    // Vérifier qu'on a soit projectedX/Y soit lat/lon
    const hasProjected = columnMapping.projectedX && columnMapping.projectedY;
    const hasLatLon = columnMapping.lat && columnMapping.lon;
    
    if (!hasProjected && !hasLatLon) {
        throw new Error('Colonnes de coordonnées non trouvées');
    }
    
    console.log(`🌍 Coordonnées projetées (Lambert): ${hasProjected ? 'OUI' : 'NON'}`);
    console.log(`🌍 Coordonnées lat/lon (WGS84): ${hasLatLon ? 'OUI' : 'NON'}`);
    
    let validRows = 0;
    let invalidRows = 0;
    
    csvData.forEach((row, index) => {
        const fileName = row[columnMapping.filename];
        if (!fileName) {
            invalidRows++;
            return;
        }
        
        let lat, lon, x, y, z, heading;
        
        // PRIORITÉ : Utiliser projectedX/Y/Z si disponibles (coordonnées Lambert exactes)
        if (hasProjected) {
            x = parseFloat(row[columnMapping.projectedX]);
            y = parseFloat(row[columnMapping.projectedY]);
            z = columnMapping.projectedZ ? parseFloat(row[columnMapping.projectedZ]) || 0 : 0;
            
            if (isNaN(x) || isNaN(y)) {
                console.warn(`Ligne ${index + 1}: projectedX/Y invalides`, row);
                invalidRows++;
                return;
            }
            
            // Utiliser lat/lon du CSV pour la carte (déjà en WGS84)
            if (hasLatLon) {
                lat = parseFloat(row[columnMapping.lat]);
                lon = parseFloat(row[columnMapping.lon]);
            } else {
                // Convertir Lambert vers WGS84 pour affichage carte
                const wgs84 = lambertCC43ToWGS84(x, y);
                lat = wgs84.lat;
                lon = wgs84.lon;
            }
        } else {
            // Sinon utiliser lat/lon et convertir
            lat = parseFloat(row[columnMapping.lat]);
            lon = parseFloat(row[columnMapping.lon]);
            z = columnMapping.alt ? parseFloat(row[columnMapping.alt]) || 0 : 0;
            
            if (isNaN(lat) || isNaN(lon)) {
                invalidRows++;
                return;
            }
            
            const lambert = wgs84ToLambertCC43(lat, lon);
            x = lambert.x;
            y = lambert.y;
        }
        
        // Altitude depuis altitude_ellipsoidal ou projectedZ
        if (columnMapping.altitudeEllipsoidal) {
            z = parseFloat(row[columnMapping.altitudeEllipsoidal]) || z;
        }
        
        // Heading
        heading = columnMapping.heading ? parseFloat(row[columnMapping.heading]) || 0 : 0;
        
        // Extraire ID station (6 chiffres)
        const match = String(fileName).match(/(\d{6})/);
        const stationId = match ? match[1] : `S${String(index).padStart(4, '0')}`;
        
        if (!stations[stationId]) {
            stations[stationId] = [];
        }
        
        stations[stationId].push({
            filename: String(fileName).trim(),
            lat: lat,
            lon: lon,
            x: x,           // Coordonnée Lambert X (projectedX)
            y: y,           // Coordonnée Lambert Y (projectedY)
            z: z,           // Coordonnée Lambert Z (projectedZ)
            altitude: z,
            heading: heading
        });
        
        validRows++;
    });
    
    console.log(`✅ Lignes valides: ${validRows}, ❌ Invalides: ${invalidRows}`);
    
    // Création de  la structure finale
    const stationsSummary = [];
    const allData = {};
    
    Object.keys(stations).sort().forEach(stationId => {
        const panoramas = stations[stationId];
        const first = panoramas[0];
        
        if (isNaN(first.lat) || isNaN(first.lon)) {
            return;
        }
        
        stationsSummary.push({
            id: stationId,
            name: `Station ${stationId}`,
            lat: first.lat,
            lon: first.lon,
            x: first.x,
            y: first.y,
            z: first.z,
            heading: first.heading,
            panoramas: panoramas.map(p => p.filename),
            count: panoramas.length
        });
        
        allData[stationId] = panoramas;
    });
    
    console.log('📊 Nombre de stations:', stationsSummary.length);
    
    if (stationsSummary.length > 0) {
        console.log('📍 Exemple - Première station:');
        console.log('   Lat/Lon:', stationsSummary[0].lat, stationsSummary[0].lon);
        console.log('   X/Y/Z Lambert:', stationsSummary[0].x, stationsSummary[0].y, stationsSummary[0].z);
    }
    
    return { stations: stationsSummary, all_data: allData };
}

// ============================================================
// DÉTECTION AUTOMATIQUE DES COLONNES - AMÉLIORÉE
// ============================================================

function detectColumns(columns) {
    const mapping = {
        filename: null,
        lat: null,
        lon: null,
        projectedX: null,
        projectedY: null,
        projectedZ: null,
        alt: null,
        altitudeEllipsoidal: null,
        heading: null
    };
    
    columns.forEach(col => {
        const colLower = col.toLowerCase();
        
        // Filename
        if (colLower.includes('file_name') || colLower.includes('filename')) {
            mapping.filename = col;
        }
        
        // Latitude
        if (colLower.includes('latitude') && !colLower.includes('projected')) {
            mapping.lat = col;
        }
        
        // Longitude
        if (colLower.includes('longitude') && !colLower.includes('projected')) {
            mapping.lon = col;
        }
        
        // ProjectedX (Lambert X) - PRIORITAIRE
        if (colLower.includes('projectedx') || colLower === 'x[m]' || colLower === 'x') {
            mapping.projectedX = col;
        }
        
        // ProjectedY (Lambert Y) - PRIORITAIRE
        if (colLower.includes('projectedy') || colLower === 'y[m]' || colLower === 'y') {
            mapping.projectedY = col;
        }
        
        // ProjectedZ (Lambert Z)
        if (colLower.includes('projectedz') || colLower === 'z[m]') {
            mapping.projectedZ = col;
        }
        
        // Altitude ellipsoidal
        if (colLower.includes('altitude_ellipsoidal') || colLower.includes('altitude[m]')) {
            mapping.altitudeEllipsoidal = col;
        }
        
        // Heading
        if (colLower.includes('heading')) {
            mapping.heading = col;
        }
    });
    
    return mapping;
}

// ============================================================
// CONVERSION Lambert CC43 <-> WGS84
// ============================================================

function wgs84ToLambertCC43(lat, lon) {
    const a = 6378137.0;
    const e = 0.0818191910428;
    const n = 0.7289686274;
    const c = 4311679.0;
    const xs = 1700000.0;
    const ys = 3200000.0;
    const lon0 = 3.0;
    const lat0 = 43.0;
    
    const latRad = lat * Math.PI / 180;
    const lonRad = lon * Math.PI / 180;
    const lon0Rad = lon0 * Math.PI / 180;
    
    const sinLat = Math.sin(latRad);
    const L = Math.log(Math.tan(Math.PI / 4 + latRad / 2) * 
              Math.pow((1 - e * sinLat) / (1 + e * sinLat), e / 2));
    
    const sinLat0 = Math.sin(lat0 * Math.PI / 180);
    const L0 = Math.log(Math.tan(Math.PI / 4 + lat0 * Math.PI / 360) * 
               Math.pow((1 - e * sinLat0) / (1 + e * sinLat0), e / 2));
    
    const gamma = n * (lonRad - lon0Rad);
    const R = c * Math.exp(-n * L);
    const R0 = c * Math.exp(-n * L0);
    
    const x = xs + R * Math.sin(gamma);
    const y = ys + R0 - R * Math.cos(gamma);
    
    return { x, y };
}

function lambertCC43ToWGS84(x, y) {
    const e = 0.0818191910428;
    const n = 0.7289686274;
    const c = 4311679.0;
    const xs = 1700000.0;
    const ys = 3200000.0;
    const lon0 = 3.0;
    const lat0 = 43.0;
    
    const sinLat0 = Math.sin(lat0 * Math.PI / 180);
    const L0 = Math.log(Math.tan(Math.PI / 4 + lat0 * Math.PI / 360) * 
               Math.pow((1 - e * sinLat0) / (1 + e * sinLat0), e / 2));
    const R0 = c * Math.exp(-n * L0);
    
    const dx = x - xs;
    const dy = R0 - (y - ys);
    
    const R = Math.sqrt(dx * dx + dy * dy);
    const gamma = Math.atan2(dx, dy);
    
    const L = -Math.log(R / c) / n;
    const lon = gamma / n + lon0 * Math.PI / 180;
    
    let lat = 2 * Math.atan(Math.exp(L)) - Math.PI / 2;
    for (let i = 0; i < 10; i++) {
        const sinLat = Math.sin(lat);
        const newLat = 2 * Math.atan(
            Math.pow((1 + e * sinLat) / (1 - e * sinLat), e / 2) * Math.exp(L)
        ) - Math.PI / 2;
        
        if (Math.abs(newLat - lat) < 1e-11) break;
        lat = newLat;
    }
    
    return {
        lat: lat * 180 / Math.PI,
        lon: lon * 180 / Math.PI
    };
}

// ============================================================
// LOADING
// ============================================================

function showLoading(message = 'Chargement...') {
    let loading = document.getElementById('loading-indicator');
    if (!loading) {
        loading = document.createElement('div');
        loading.id = 'loading-indicator';
        loading.className = 'loading';
        document.body.appendChild(loading);
    }
    
    loading.innerHTML = `
        <div class="spinner"></div>
        <div>${message}</div>
    `;
    loading.style.display = 'flex';
}

function hideLoading() {
    const loading = document.getElementById('loading-indicator');
    if (loading) {
        loading.style.display = 'none';
    }
}
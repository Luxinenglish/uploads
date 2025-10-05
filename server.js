// server.js - Serveur Node.js avec Express et HTML intégré
const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs').promises;
const crypto = require('crypto');
const cors = require('cors');

const app = express();
const PORT = 1000;

// Middleware
app.use(cors());
app.use(express.json());

// Configuration du stockage
const UPLOAD_DIR = path.join(__dirname, 'uploads');
const METADATA_FILE = path.join(__dirname, 'shares.json');
const MAX_FILE_SIZE = 1024 * 1024 * 1024; // 1 Go

// Créer le dossier uploads s'il n'existe pas
(async () => {
    try {
        await fs.mkdir(UPLOAD_DIR, { recursive: true });
        try {
            await fs.access(METADATA_FILE);
        } catch {
            await fs.writeFile(METADATA_FILE, JSON.stringify({}));
        }
        console.log('✅ Initialisation terminée');
    } catch (error) {
        console.error('❌ Erreur lors de l\'initialisation:', error);
    }
})();

// Configuration de multer pour l'upload
const storage = multer.diskStorage({
    destination: async (req, file, cb) => {
        cb(null, UPLOAD_DIR);
    },
    filename: (req, file, cb) => {
        const uuid = crypto.randomUUID();
        const ext = path.extname(file.originalname);
        cb(null, `${uuid}${ext}`);
    }
});

const upload = multer({
    storage: storage,
    limits: { fileSize: MAX_FILE_SIZE }
});

// Fonctions utilitaires
async function loadShares() {
    try {
        const data = await fs.readFile(METADATA_FILE, 'utf8');
        return JSON.parse(data);
    } catch {
        return {};
    }
}

async function saveShares(shares) {
    await fs.writeFile(METADATA_FILE, JSON.stringify(shares, null, 2));
}

async function cleanExpiredShares() {
    const shares = await loadShares();
    const now = new Date();
    let hasChanges = false;

    for (const [shareId, shareData] of Object.entries(shares)) {
        const expiresAt = new Date(shareData.expiresAt);
        if (expiresAt < now) {
            console.log(`🗑️ Suppression du partage expiré: ${shareId}`);

            for (const file of shareData.files) {
                try {
                    await fs.unlink(path.join(UPLOAD_DIR, file.storedName));
                } catch (error) {
                    console.error(`Erreur suppression ${file.storedName}:`, error.message);
                }
            }

            delete shares[shareId];
            hasChanges = true;
        }
    }

    if (hasChanges) {
        await saveShares(shares);
    }
}

// Nettoyer toutes les minutes
setInterval(cleanExpiredShares, 60000);
cleanExpiredShares();

// HTML intégré
const HTML_PAGE = `<!DOCTYPE html>
<html lang="fr">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>FileShare - Partage de Fichiers Sécurisé</title>
    <!-- statistics -->
    <script src="https://stat.pixelserver.fr/tracker.js" async></script>
    <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            min-height: 100vh;
            display: flex;
            flex-direction: column;
            align-items: center;
            padding: 20px;
        }
        .container { max-width: 800px; width: 100%; margin-top: 40px; }
        header { text-align: center; color: white; margin-bottom: 40px; }
        h1 { font-size: 3em; margin-bottom: 10px; font-weight: 700; }
        .subtitle { font-size: 1.2em; opacity: 0.95; }
        .card {
            background: white;
            border-radius: 20px;
            padding: 50px;
            box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3);
            transition: transform 0.3s ease;
        }
        .card:hover { transform: translateY(-5px); }
        .upload-zone {
            border: 3px dashed #667eea;
            border-radius: 15px;
            padding: 60px 20px;
            text-align: center;
            cursor: pointer;
            transition: all 0.3s ease;
            background: #f8f9ff;
        }
        .upload-zone:hover, .upload-zone.dragover {
            background: #e8ebff;
            border-color: #764ba2;
            transform: scale(1.02);
        }
        .upload-zone.disabled { opacity: 0.5; cursor: not-allowed; }
        .upload-icon { font-size: 4em; margin-bottom: 20px; }
        .upload-text { font-size: 1.3em; color: #333; margin-bottom: 10px; font-weight: 600; }
        .upload-subtext { color: #666; font-size: 0.95em; }
        .size-limit { text-align: center; color: #666; font-size: 0.9em; margin-top: 10px; }
        #fileInput { display: none; }
        .file-list { margin-top: 30px; }
        .file-item {
            background: #f8f9ff;
            padding: 15px 20px;
            border-radius: 10px;
            margin-bottom: 10px;
            display: flex;
            justify-content: space-between;
            align-items: center;
            animation: slideIn 0.3s ease;
        }
        @keyframes slideIn {
            from { opacity: 0; transform: translateX(-20px); }
            to { opacity: 1; transform: translateX(0); }
        }
        .file-info { display: flex; align-items: center; gap: 15px; }
        .file-name { font-weight: 600; color: #333; }
        .file-size { color: #666; font-size: 0.9em; }
        .remove-btn {
            background: #ff4757;
            color: white;
            border: none;
            padding: 8px 15px;
            border-radius: 5px;
            cursor: pointer;
            transition: background 0.3s ease;
        }
        .remove-btn:hover { background: #ff3838; }
        .options { margin-top: 30px; padding: 20px; background: #f8f9ff; border-radius: 10px; }
        .option-group { margin-bottom: 20px; }
        label { display: block; margin-bottom: 8px; color: #333; font-weight: 600; }
        select, input[type="password"] {
            width: 100%;
            padding: 12px;
            border: 2px solid #e0e0e0;
            border-radius: 8px;
            font-size: 1em;
            transition: border-color 0.3s ease;
        }
        select:focus, input[type="password"]:focus { outline: none; border-color: #667eea; }
        .btn {
            width: 100%;
            padding: 18px;
            color: white;
            border: none;
            border-radius: 10px;
            font-size: 1.2em;
            font-weight: 600;
            cursor: pointer;
            margin-top: 20px;
            transition: transform 0.3s ease, box-shadow 0.3s ease;
        }
        .btn:disabled { opacity: 0.5; cursor: not-allowed; transform: none; }
        .btn-primary { background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); }
        .btn-primary:hover:not(:disabled) {
            transform: translateY(-2px);
            box-shadow: 0 10px 30px rgba(102, 126, 234, 0.4);
        }
        .btn-success { background: linear-gradient(135deg, #10ac84 0%, #0fb377 100%); }
        .btn-success:hover:not(:disabled) {
            transform: translateY(-2px);
            box-shadow: 0 10px 30px rgba(16, 172, 132, 0.4);
        }
        .progress-bar {
            width: 100%;
            height: 8px;
            background: #e0e0e0;
            border-radius: 4px;
            overflow: hidden;
            margin-top: 15px;
        }
        .progress-fill {
            height: 100%;
            background: linear-gradient(90deg, #667eea 0%, #764ba2 100%);
            transition: width 0.3s ease;
        }
        .alert {
            padding: 15px 20px;
            border-radius: 10px;
            margin-bottom: 20px;
            text-align: center;
            animation: slideIn 0.3s ease;
        }
        .alert-error { background: #ff4757; color: white; }
        .alert-success { background: #10ac84; color: white; }
        .link-box {
            background: white;
            padding: 15px;
            border-radius: 8px;
            margin-top: 15px;
            display: flex;
            gap: 10px;
            align-items: center;
        }
        .link-box input {
            flex: 1;
            padding: 10px;
            border: 2px solid #e0e0e0;
            border-radius: 5px;
            font-family: monospace;
        }
        .copy-btn {
            padding: 10px 20px;
            background: #667eea;
            color: white;
            border: none;
            border-radius: 5px;
            cursor: pointer;
            font-weight: 600;
            transition: background 0.3s ease;
        }
        .copy-btn:hover { background: #5568d3; }
        .detail-row {
            display: flex;
            justify-content: space-between;
            padding: 10px 0;
            border-bottom: 1px solid #e0e0e0;
        }
        .detail-row:last-child { border-bottom: none; }
        .back-btn {
            margin-top: 20px;
            padding: 12px 24px;
            background: transparent;
            color: white;
            border: 2px solid white;
            border-radius: 8px;
            cursor: pointer;
            font-weight: 600;
            transition: all 0.3s ease;
            display: inline-block;
        }
        .back-btn:hover { background: white; color: #667eea; }
        .hidden { display: none; }
        footer { margin-top: 50px; text-align: center; color: white; opacity: 0.9; }
    </style>
</head>
<body>
    <div class="container">
        <header>
            <h1>📤 FileShare</h1>
            <p class="subtitle">Partagez vos fichiers en toute simplicité</p>
        </header>

        <div id="uploadPage">
            <div class="card">
                <div id="alertContainer"></div>
                <div class="upload-zone" id="uploadZone">
                    <div class="upload-icon">☁️</div>
                    <div class="upload-text">Glissez vos fichiers ici</div>
                    <div class="upload-subtext">ou cliquez pour sélectionner</div>
                    <div class="size-limit">Limite: 1 Go maximum</div>
                    <input type="file" id="fileInput" multiple>
                </div>
                <div class="file-list" id="fileList"></div>
                <div class="options hidden" id="options">
                    <div class="option-group">
                        <label for="expiration">Durée de validité</label>
                        <select id="expiration">
                            <option value="1">1 jour</option>
                            <option value="7" selected>7 jours</option>
                            <option value="30">30 jours</option>
                        </select>
                    </div>
                    <div class="option-group">
                        <label for="password">Mot de passe (optionnel)</label>
                        <input type="password" id="password" placeholder="Protégez votre partage">
                    </div>
                    <button class="btn btn-primary" id="sendBtn">🚀 Créer le lien de partage</button>
                    <div class="progress-bar hidden" id="progressBar">
                        <div class="progress-fill" id="progressFill" style="width: 0%"></div>
                    </div>
                </div>
                <div id="successMessage"></div>
            </div>
        </div>

        <div id="downloadPage" class="hidden">
            <div class="card">
                <div id="downloadAlert"></div>
                <div style="text-align: center;">
                    <div style="font-size: 5em; margin-bottom: 20px;">📦</div>
                    <h2 id="downloadTitle">Fichiers partagés</h2>
                </div>
                <div id="fileDetails" style="background: #f8f9ff; padding: 20px; border-radius: 10px; margin: 20px 0;"></div>
                <div id="passwordSection" class="option-group hidden">
                    <label for="downloadPassword">Ce partage est protégé par mot de passe</label>
                    <input type="password" id="downloadPassword" placeholder="Entrez le mot de passe">
                </div>
                <button class="btn btn-success" id="downloadBtn">⬇️ Télécharger les fichiers</button>
                <div style="text-align: center;">
                    <button class="back-btn" onclick="window.location.href='/'">← Nouveau partage</button>
                </div>
            </div>
        </div>
    </div>
    <footer><p>✨ Partage sécurisé et temporaire de fichiers</p></footer>

    <script>
        const API_URL = window.location.origin;
        const MAX_FILE_SIZE = 1024 * 1024 * 1024;
        let selectedFiles = [];

        const uploadZone = document.getElementById('uploadZone');
        const fileInput = document.getElementById('fileInput');
        const fileList = document.getElementById('fileList');
        const options = document.getElementById('options');
        const sendBtn = document.getElementById('sendBtn');

        function formatFileSize(bytes) {
            if (bytes === 0) return '0 Bytes';
            const k = 1024;
            const sizes = ['Bytes', 'KB', 'MB', 'GB'];
            const i = Math.floor(Math.log(bytes) / Math.log(k));
            return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i];
        }

        function showAlert(message, type = 'error') {
            const container = document.getElementById('alertContainer');
            const alert = document.createElement('div');
            alert.className = \`alert alert-\${type}\`;
            alert.textContent = message;
            container.appendChild(alert);
            setTimeout(() => alert.remove(), 5000);
        }

        function showDownloadAlert(message, type = 'error') {
            document.getElementById('downloadAlert').innerHTML = \`<div class="alert alert-\${type}">\${message}</div>\`;
        }

        uploadZone.addEventListener('click', () => {
            if (!uploadZone.classList.contains('disabled')) fileInput.click();
        });

        uploadZone.addEventListener('dragover', (e) => {
            e.preventDefault();
            if (!uploadZone.classList.contains('disabled')) uploadZone.classList.add('dragover');
        });

        uploadZone.addEventListener('dragleave', () => uploadZone.classList.remove('dragover'));

        uploadZone.addEventListener('drop', (e) => {
            e.preventDefault();
            uploadZone.classList.remove('dragover');
            if (!uploadZone.classList.contains('disabled')) handleFiles(e.dataTransfer.files);
        });

        fileInput.addEventListener('change', (e) => handleFiles(e.target.files));

        function handleFiles(files) {
            const newFiles = Array.from(files);
            for (const file of newFiles) {
                if (file.size > MAX_FILE_SIZE) {
                    showAlert(\`❌ "\${file.name}" dépasse 1 Go\`);
                    return;
                }
            }
            const currentSize = selectedFiles.reduce((sum, f) => sum + f.size, 0);
            const newSize = newFiles.reduce((sum, f) => sum + f.size, 0);
            if (currentSize + newSize > MAX_FILE_SIZE) {
                showAlert('❌ Taille totale dépasse 1 Go');
                return;
            }
            selectedFiles = [...selectedFiles, ...newFiles];
            updateFileList();
            options.classList.remove('hidden');
        }

        function updateFileList() {
            fileList.innerHTML = '';
            selectedFiles.forEach((file, index) => {
                const div = document.createElement('div');
                div.className = 'file-item';
                div.innerHTML = \`
                    <div class="file-info">
                        <span>📄</span>
                        <div>
                            <div class="file-name">\${file.name}</div>
                            <div class="file-size">\${formatFileSize(file.size)}</div>
                        </div>
                    </div>
                    <button class="remove-btn" onclick="removeFile(\${index})">Supprimer</button>
                \`;
                fileList.appendChild(div);
            });
        }

        window.removeFile = function(index) {
            selectedFiles.splice(index, 1);
            updateFileList();
            if (selectedFiles.length === 0) options.classList.add('hidden');
        };

        sendBtn.addEventListener('click', async () => {
            if (selectedFiles.length === 0) return;

            const formData = new FormData();
            selectedFiles.forEach(file => formData.append('files', file));
            formData.append('expiration', document.getElementById('expiration').value);
            formData.append('password', document.getElementById('password').value);

            sendBtn.disabled = true;
            sendBtn.textContent = '⏳ Upload en cours...';
            uploadZone.classList.add('disabled');
            
            const progressBar = document.getElementById('progressBar');
            const progressFill = document.getElementById('progressFill');
            progressBar.classList.remove('hidden');

            try {
                let progress = 0;
                const progressInterval = setInterval(() => {
                    progress += 5;
                    if (progress >= 90) clearInterval(progressInterval);
                    progressFill.style.width = progress + '%';
                }, 100);

                const response = await fetch(\`\${API_URL}/api/upload\`, {
                    method: 'POST',
                    body: formData
                });

                clearInterval(progressInterval);
                progressFill.style.width = '100%';

                const data = await response.json();
                if (!response.ok) throw new Error(data.error || 'Erreur upload');

                const exp = document.getElementById('expiration').value;
                const hasPwd = document.getElementById('password').value !== '';
                const totalSize = selectedFiles.reduce((sum, f) => sum + f.size, 0);

                document.getElementById('successMessage').innerHTML = \`
                    <div class="alert alert-success">
                        <h3>✅ Fichiers uploadés avec succès !</h3>
                        <p>Expire dans \${exp} jour\${exp > 1 ? 's' : ''} \${hasPwd ? '🔒' : ''}</p>
                        <div class="link-box">
                            <input type="text" value="\${data.shareLink}" readonly id="shareLink">
                            <button class="copy-btn" onclick="copyLink()">Copier</button>
                        </div>
                        <p style="margin-top: 15px; font-size: 0.9em;">
                            \${selectedFiles.length} fichier\${selectedFiles.length > 1 ? 's' : ''} • \${formatFileSize(totalSize)}
                        </p>
                    </div>
                \`;
            } catch (error) {
                showAlert('❌ ' + error.message);
            } finally {
                progressBar.classList.add('hidden');
                progressFill.style.width = '0%';
                sendBtn.disabled = false;
                sendBtn.textContent = '🚀 Créer le lien de partage';
                uploadZone.classList.remove('disabled');
            }
        });

        window.copyLink = function() {
            const input = document.getElementById('shareLink');
            input.select();
            document.execCommand('copy');
            event.target.textContent = '✓ Copié !';
            setTimeout(() => event.target.textContent = 'Copier', 2000);
        };

        async function loadDownloadPage(shareId) {
            try {
                const response = await fetch(\`\${API_URL}/api/share/\${shareId}\`);
                if (!response.ok) {
                    const data = await response.json();
                    throw new Error(data.error || 'Erreur chargement');
                }

                const shareData = await response.json();
                document.getElementById('uploadPage').classList.add('hidden');
                document.getElementById('downloadPage').classList.remove('hidden');

                const totalSize = shareData.files.reduce((acc, f) => acc + f.size, 0);
                const expDate = new Date(shareData.expiresAt).toLocaleDateString('fr-FR', {
                    year: 'numeric', month: 'long', day: 'numeric',
                    hour: '2-digit', minute: '2-digit'
                });

                let filesHTML = '<div class="detail-row"><strong>Fichiers:</strong><span></span></div>';
                shareData.files.forEach(file => {
                    filesHTML += \`
                        <div class="detail-row">
                            <span>📄 \${file.originalName}</span>
                            <span>\${formatFileSize(file.size)}</span>
                        </div>
                    \`;
                });

                document.getElementById('fileDetails').innerHTML = \`
                    \${filesHTML}
                    <div class="detail-row"><strong>Taille totale:</strong><span>\${formatFileSize(totalSize)}</span></div>
                    <div class="detail-row"><strong>Expire le:</strong><span>\${expDate}</span></div>
                \`;

                if (shareData.hasPassword) {
                    document.getElementById('passwordSection').classList.remove('hidden');
                }

                document.getElementById('downloadBtn').onclick = () => downloadFiles(shareId, shareData.files);
            } catch (error) {
                document.getElementById('uploadPage').classList.add('hidden');
                document.getElementById('downloadPage').classList.remove('hidden');
                document.getElementById('downloadTitle').textContent = 'Erreur';
                document.getElementById('fileDetails').innerHTML = \`<p style="text-align:center;color:#666;">\${error.message}</p>\`;
                document.getElementById('downloadBtn').classList.add('hidden');
                document.getElementById('passwordSection').classList.add('hidden');
            }
        }

        async function downloadFiles(shareId, files) {
            const password = document.getElementById('downloadPassword').value;
            try {
                const response = await fetch(\`\${API_URL}/api/download/\${shareId}\`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ password })
                });

                if (!response.ok) {
                    const data = await response.json();
                    throw new Error(data.error || 'Erreur téléchargement');
                }

                const data = await response.json();
                document.getElementById('downloadAlert').innerHTML = '';

                data.files.forEach((file, index) => {
                    setTimeout(() => {
                        const a = document.createElement('a');
                        a.href = \`\${API_URL}\${file.downloadUrl}\`;
                        a.download = file.originalName;
                        document.body.appendChild(a);
                        a.click();
                        document.body.removeChild(a);
                    }, index * 500);
                });

                document.getElementById('downloadBtn').textContent = '✅ Téléchargement...';
                setTimeout(() => {
                    document.getElementById('downloadBtn').textContent = '⬇️ Télécharger les fichiers';
                }, data.files.length * 500 + 1000);
            } catch (error) {
                showDownloadAlert('❌ ' + error.message, 'error');
            }
        }

        window.addEventListener('DOMContentLoaded', () => {
            const urlParams = new URLSearchParams(window.location.search);
            const shareId = urlParams.get('s');
            if (shareId) loadDownloadPage(shareId);
        });
    </script>
</body>
</html>`;

// Routes API
app.post('/api/upload', upload.array('files'), async (req, res) => {
    try {
        const { expiration, password } = req.body;

        if (!req.files || req.files.length === 0) {
            return res.status(400).json({ error: 'Aucun fichier uploadé' });
        }

        const totalSize = req.files.reduce((sum, f) => sum + f.size, 0);
        if (totalSize > MAX_FILE_SIZE) {
            for (const file of req.files) {
                await fs.unlink(file.path);
            }
            return res.status(400).json({ error: 'Taille totale dépasse 1 Go' });
        }

        const shareId = crypto.randomUUID();
        const expirationDays = parseInt(expiration) || 7;

        const filesData = req.files.map(file => ({
            uuid: crypto.randomUUID(),
            originalName: file.originalname,
            storedName: file.filename,
            size: file.size,
            type: file.mimetype
        }));

        const shareData = {
            id: shareId,
            files: filesData,
            expiration: expirationDays,
            password: password || null,
            createdAt: new Date().toISOString(),
            expiresAt: new Date(Date.now() + expirationDays * 24 * 60 * 60 * 1000).toISOString()
        };

        const shares = await loadShares();
        shares[shareId] = shareData;
        await saveShares(shares);

        console.log(`✅ Nouveau partage: ${shareId} (${req.files.length} fichiers)`);

        res.json({
            success: true,
            shareId: shareId,
            shareLink: `${req.protocol}://${req.get('host')}/?s=${shareId}`
        });
    } catch (error) {
        console.error('Erreur upload:', error);
        res.status(500).json({ error: 'Erreur lors de l\'upload' });
    }
});

app.get('/api/share/:shareId', async (req, res) => {
    try {
        await cleanExpiredShares();
        const shares = await loadShares();
        const shareData = shares[req.params.shareId];

        if (!shareData) {
            return res.status(404).json({ error: 'Partage introuvable' });
        }

        if (new Date(shareData.expiresAt) < new Date()) {
            return res.status(410).json({ error: 'Partage expiré' });
        }

        res.json({
            id: shareData.id,
            files: shareData.files.map(f => ({
                uuid: f.uuid,
                originalName: f.originalName,
                size: f.size,
                type: f.type
            })),
            hasPassword: !!shareData.password,
            expiration: shareData.expiration,
            expiresAt: shareData.expiresAt,
            createdAt: shareData.createdAt
        });
    } catch (error) {
        console.error('Erreur:', error);
        res.status(500).json({ error: 'Erreur serveur' });
    }
});

app.post('/api/download/:shareId', async (req, res) => {
    try {
        const { password } = req.body;
        const shares = await loadShares();
        const shareData = shares[req.params.shareId];

        if (!shareData) {
            return res.status(404).json({ error: 'Partage introuvable' });
        }

        if (new Date(shareData.expiresAt) < new Date()) {
            return res.status(410).json({ error: 'Partage expiré' });
        }

        if (shareData.password && shareData.password !== password) {
            return res.status(401).json({ error: 'Mot de passe incorrect' });
        }

        res.json({
            success: true,
            files: shareData.files.map(f => ({
                uuid: f.uuid,
                originalName: f.originalName,
                downloadUrl: `/api/file/${req.params.shareId}/${f.uuid}`
            }))
        });
    } catch (error) {
        console.error('Erreur:', error);
        res.status(500).json({ error: 'Erreur serveur' });
    }
});

app.get('/api/file/:shareId/:fileUuid', async (req, res) => {
    try {
        const shares = await loadShares();
        const shareData = shares[req.params.shareId];

        if (!shareData) {
            return res.status(404).send('Partage introuvable');
        }

        if (new Date(shareData.expiresAt) < new Date()) {
            return res.status(410).send('Partage expiré');
        }

        const file = shareData.files.find(f => f.uuid === req.params.fileUuid);
        if (!file) {
            return res.status(404).send('Fichier introuvable');
        }

        const filePath = path.join(UPLOAD_DIR, file.storedName);

        try {
            await fs.access(filePath);
        } catch {
            return res.status(404).send('Fichier introuvable sur le serveur');
        }

        res.download(filePath, file.originalName);
    } catch (error) {
        console.error('Erreur:', error);
        res.status(500).send('Erreur serveur');
    }
});

// Route principale - servir le HTML intégré
// Route principale - servir le HTML intégré
app.get('/', (req, res) => {
    res.send(HTML_PAGE);
});
// Démarrage du serveur
app.listen(PORT, () => {
    console.log(`
╔═══════════════════════════════════════════════════════╗
║                                                       ║
║   🚀 Serveur FileShare démarré avec succès !         ║
║                                                       ║
║   📍 URL: http://localhost:${PORT}                      ║
║   📁 Uploads: ${UPLOAD_DIR}        ║
║   📋 Metadata: ${METADATA_FILE}       ║
║                                                       ║
║   ✨ Fonctionnalités:                                ║
║   • Upload jusqu'à 1 Go                              ║
║   • Liens avec UUID sécurisés                        ║
║   • Expiration automatique (1-30 jours)              ║
║   • Protection par mot de passe                      ║
║   • Nettoyage automatique des fichiers               ║
║                                                       ║
╚═══════════════════════════════════════════════════════╝
    `);
});

// Gestion de la fermeture propre
process.on('SIGTERM', async () => {
    console.log('\n🛑 Arrêt du serveur...');
    await cleanExpiredShares();
    console.log('✅ Nettoyage terminé');
    process.exit(0);
});

process.on('SIGINT', async () => {
    console.log('\n🛑 Arrêt du serveur...');
    await cleanExpiredShares();
    console.log('✅ Nettoyage terminé');
    process.exit(0);
});
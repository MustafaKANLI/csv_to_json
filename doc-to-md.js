document.addEventListener('DOMContentLoaded', () => {
    let state = { files: [], activeFileId: null };
    let lastFileListFingerprint = '';

    const dropzone = document.getElementById('dropzone');
    const fileInput = document.getElementById('file-input');
    const fileList = document.getElementById('file-list');
    const fileCountSpan = document.getElementById('file-count');
    const clearAllBtn = document.getElementById('clear-all-btn');
    const tabsList = document.getElementById('tabs-list');
    const activeFileMeta = document.getElementById('active-file-meta');
    const metaRowsCount = document.getElementById('meta-rows-count');
    const codeDisplay = document.getElementById('code-display');
    const codeLines = document.getElementById('code-lines');
    const copyBtn = document.getElementById('copy-btn');
    const downloadBtn = document.getElementById('download-btn');
    const downloadAllBtn = document.getElementById('download-all-btn');
    const emptyPlaceholder = document.getElementById('empty-placeholder');
    const toast = document.getElementById('toast');

    dropzone.addEventListener('dragover', (e) => { e.preventDefault(); dropzone.classList.add('dragover'); });
    dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));
    dropzone.addEventListener('drop', (e) => { e.preventDefault(); dropzone.classList.remove('dragover'); handleFiles(e.dataTransfer.files); });
    dropzone.addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', (e) => { handleFiles(e.target.files); fileInput.value = ''; });

    clearAllBtn.addEventListener('click', () => { state = { files: [], activeFileId: null }; updateUI(); });

    copyBtn.addEventListener('click', () => {
        const f = state.files.find(f => f.id === state.activeFileId);
        if (!f) return;
        navigator.clipboard.writeText(f.data).then(() => showToast('Copied!')).catch(() => showToast('Error', true));
    });

    downloadBtn.addEventListener('click', () => {
        const f = state.files.find(f => f.id === state.activeFileId);
        if (!f) return;
        const blob = new Blob([f.data], { type: 'text/markdown' });
        const url = URL.createObjectURL(blob);
        const name = f.name.replace(/\.(doc|docx)$/i, '') + '.md';
        const a = document.createElement('a');
        a.href = url; a.download = name; a.style.display = 'none';
        document.body.appendChild(a); a.click(); document.body.removeChild(a);
        URL.revokeObjectURL(url);
    });

    downloadAllBtn.addEventListener('click', async () => {
        if (typeof JSZip === 'undefined') { showToast('ZIP library not loaded.', true); return; }
        const zip = new JSZip();
        state.files.forEach(file => {
            const name = file.name.replace(/\.(doc|docx)$/i, '') + '.md';
            zip.file(name, file.data);
        });
        const content = await zip.generateAsync({ type: 'blob' });
        const url = URL.createObjectURL(content);
        const a = document.createElement('a');
        a.href = url; a.download = 'word_to_md_export.zip'; a.style.display = 'none';
        document.body.appendChild(a); a.click(); document.body.removeChild(a);
        URL.revokeObjectURL(url);
        showToast(`${state.files.length} files downloaded as ZIP!`);
    });

    async function handleFiles(files) {
        const wordFiles = Array.from(files).filter(f => {
            const n = f.name.toLowerCase();
            return n.endsWith('.doc') || n.endsWith('.docx');
        });
        if (!wordFiles.length) { showToast('Please upload .doc or .docx files!', true); return; }

        for (const file of wordFiles) {
            const ext = file.name.substring(file.name.lastIndexOf('.')).toLowerCase();
            const fileId = Date.now() + '_' + Math.random().toString(36).substr(2, 5);

            if (ext === '.docx') {
                try {
                    const arrayBuffer = await file.arrayBuffer();
                    const result = await mammoth.convertToHtml({ arrayBuffer });
                    const ts = new TurndownService({ headingStyle: 'atx' });
                    const markdown = ts.turndown(result.value);
                    state.files.push({ id: fileId, name: file.name, size: file.size, type: 'docx', data: markdown });
                    if (!state.activeFileId) state.activeFileId = fileId;
                } catch (err) {
                    showToast(file.name + ' could not be read.', true);
                }
            } else if (ext === '.doc') {
                try {
                    const formData = new FormData();
                    formData.append('file', file);
                    const res = await fetch('/api/convert-doc', { method: 'POST', body: formData });
                    const json = await res.json();
                    if (!res.ok || !json.success) throw new Error(json.error || 'Server error');
                    state.files.push({ id: fileId, name: file.name, size: file.size, type: 'doc', data: json.text });
                    if (!state.activeFileId) state.activeFileId = fileId;
                } catch (err) {
                    showToast(file.name + ': ' + (err.message || 'DOC parse failed. Is npm start running?'), true);
                }
            }
            updateUI();
        }
    }

    function updateUI() {
        if (!state.files.length) {
            emptyPlaceholder.classList.remove('hidden');
            fileList.classList.add('hidden');
            clearAllBtn.classList.add('hidden');
            tabsList.innerHTML = '';
            codeDisplay.innerHTML = '<code><div class="code-placeholder-text">Upload a .doc or .docx file to get started.</div></code>';
            codeLines.innerHTML = '';
            activeFileMeta.classList.add('hidden');
            copyBtn.disabled = true; downloadBtn.disabled = true;
            downloadAllBtn.classList.add('hidden');
            fileCountSpan.textContent = '0'; lastFileListFingerprint = '';
            return;
        }
        emptyPlaceholder.classList.add('hidden');
        fileList.classList.remove('hidden');
        clearAllBtn.classList.remove('hidden');
        activeFileMeta.classList.remove('hidden');
        downloadAllBtn.classList[state.files.length > 1 ? 'remove' : 'add']('hidden');
        fileCountSpan.textContent = state.files.length;

        const fp = state.files.map(f => f.id).join(',');
        if (fp !== lastFileListFingerprint) {
            lastFileListFingerprint = fp;
            fileList.innerHTML = '';
            state.files.forEach(file => {
                const li = document.createElement('li');
                li.className = `file-item ${file.id === state.activeFileId ? 'active' : ''}`;
                const icon = file.type === 'docx' ? '📄' : '📃';
                li.innerHTML = `
                    <div class="file-info">
                        <span class="file-status-icon">${icon}</span>
                        <div class="file-details">
                            <span class="file-name">${escapeHtml(file.name)}</span>
                            <span class="file-meta">${formatBytes(file.size)} • ${file.type.toUpperCase()}</span>
                        </div>
                    </div>
                    <button class="remove-file-btn" data-id="${file.id}">✕</button>`;
                li.addEventListener('click', () => { state.activeFileId = file.id; updateUI(); });
                li.querySelector('.remove-file-btn').addEventListener('click', (e) => { e.stopPropagation(); state.files = state.files.filter(f => f.id !== file.id); if (state.activeFileId === file.id) state.activeFileId = state.files[0]?.id || null; updateUI(); });
                fileList.appendChild(li);
            });
            tabsList.innerHTML = '';
            state.files.forEach(file => {
                const btn = document.createElement('button');
                btn.className = `tab-btn ${file.id === state.activeFileId ? 'active' : ''}`;
                btn.textContent = file.name;
                btn.addEventListener('click', () => { state.activeFileId = file.id; updateUI(); });
                tabsList.appendChild(btn);
            });
        } else {
            fileList.querySelectorAll('.file-item').forEach(li => li.classList.toggle('active', li.querySelector('.remove-file-btn')?.dataset.id === state.activeFileId));
            tabsList.querySelectorAll('.tab-btn').forEach((btn, i) => btn.classList.toggle('active', state.files[i]?.id === state.activeFileId));
        }

        const activeFile = state.files.find(f => f.id === state.activeFileId);
        if (activeFile) {
            const lines = activeFile.data.split('\n').length;
            metaRowsCount.innerHTML = `<strong>File:</strong> ${escapeHtml(activeFile.name)} | <strong>Lines:</strong> ${lines} | <strong>Format:</strong> ${activeFile.type.toUpperCase()}`;
            renderPreview(activeFile);
            copyBtn.disabled = false; downloadBtn.disabled = false;
        }
    }

    function renderPreview(file) {
        const text = file.data;
        codeDisplay.innerHTML = `<code>${escapeHtml(text)}</code>`;
        const lines = text.split('\n').length;
        let html = '';
        for (let i = 1; i <= lines; i++) html += `<div>${i}</div>`;
        codeLines.innerHTML = html;
    }

    function formatBytes(b) { if (!b) return '0 B'; const i = Math.floor(Math.log(b)/Math.log(1024)); return (b/Math.pow(1024,i)).toFixed(1)+' '+['B','KB','MB','GB'][i]; }
    function escapeHtml(s) { return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }

    let toastTimeout;
    function showToast(msg, isError = false) {
        clearTimeout(toastTimeout);
        toast.textContent = msg;
        toast.style.background = isError ? 'rgba(244,63,94,0.95)' : 'rgba(16,185,129,0.95)';
        toast.classList.add('show');
        toastTimeout = setTimeout(() => toast.classList.remove('show'), 2500);
    }
});

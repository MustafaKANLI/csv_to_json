document.addEventListener('DOMContentLoaded', () => {
    let state = { files: [], activeFileId: null };

    const dropzone = document.getElementById('dropzone');
    const fileInput = document.getElementById('file-input');
    const headersOnlyCheckbox = document.getElementById('headers-only-checkbox');
    const indentSelect = document.getElementById('indent-select');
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
    const emptyPlaceholder = document.getElementById('empty-placeholder');
    const toast = document.getElementById('toast');

    dropzone.addEventListener('dragover', (e) => { e.preventDefault(); dropzone.classList.add('dragover'); });
    dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));
    dropzone.addEventListener('drop', (e) => { e.preventDefault(); dropzone.classList.remove('dragover'); handleFiles(e.dataTransfer.files); });
    dropzone.addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', (e) => { handleFiles(e.target.files); fileInput.value = ''; });

    headersOnlyCheckbox.addEventListener('change', () => { updateUI(); });
    indentSelect.addEventListener('change', () => { const f = state.files.find(f => f.id === state.activeFileId); if (f) renderPreview(f); });
    clearAllBtn.addEventListener('click', () => { state = { files: [], activeFileId: null }; updateUI(); });

    copyBtn.addEventListener('click', () => {
        const f = state.files.find(f => f.id === state.activeFileId);
        if (!f) return;
        navigator.clipboard.writeText(generateJson(f)).then(() => showToast('Kopyalandı!')).catch(() => showToast('Hata', true));
    });

    downloadBtn.addEventListener('click', () => {
        const f = state.files.find(f => f.id === state.activeFileId);
        if (!f) return;
        const text = generateJson(f);
        const blob = new Blob([text], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        let name = f.name.replace(/\.csv$/i, '');
        if (headersOnlyCheckbox.checked) name += '_headers';
        const a = document.createElement('a');
        a.href = url; a.download = name + '.json'; a.click();
        URL.revokeObjectURL(url);
    });

    function handleFiles(files) {
        const csvFiles = Array.from(files).filter(f => f.name.toLowerCase().endsWith('.csv') || f.type === 'text/csv');
        if (!csvFiles.length) { showToast('Lütfen .csv dosyası yükleyin!', true); return; }
        let loaded = 0;
        csvFiles.forEach(file => {
            const reader = new FileReader();
            reader.onload = (e) => {
                const parsed = parseCSV(e.target.result);
                state.files.push({
                    id: Date.now() + '_' + Math.random().toString(36).substr(2, 5),
                    name: file.name, size: file.size,
                    headers: parsed.headers, data: parsed.data
                });
                if (++loaded === csvFiles.length) {
                    if (!state.activeFileId) state.activeFileId = state.files[state.files.length - 1].id;
                    updateUI();
                }
            };
            reader.readAsText(file, 'UTF-8');
        });
    }

    function parseCSV(text) {
        const firstLine = text.split(/\r?\n/)[0] || '';
        const delimiter = (firstLine.match(/,/g) || []).length >= (firstLine.match(/;/g) || []).length ? ',' : ';';
        const rows = []; let currentRow = [], currentCell = '', inQuotes = false;
        for (let i = 0; i < text.length; i++) {
            const char = text[i], next = text[i + 1];
            if (inQuotes) {
                if (char === '"' && next === '"') { currentCell += '"'; i++; }
                else if (char === '"') inQuotes = false;
                else currentCell += char;
            } else {
                if (char === '"') inQuotes = true;
                else if (char === delimiter) { currentRow.push(currentCell.trim()); currentCell = ''; }
                else if (char === '\r' || char === '\n') {
                    currentRow.push(currentCell.trim()); currentCell = '';
                    if (currentRow.some(c => c)) rows.push(currentRow);
                    currentRow = [];
                    if (char === '\r' && next === '\n') i++;
                } else currentCell += char;
            }
        }
        if (currentCell || currentRow.length) { currentRow.push(currentCell.trim()); if (currentRow.some(c => c)) rows.push(currentRow); }
        if (!rows.length) return { headers: [], data: [] };
        const headers = rows[0].map((h, i) => h.trim() || `Column_${i + 1}`);
        const data = rows.slice(1).map(row => {
            const obj = {};
            headers.forEach((h, i) => {
                const v = (row[i] || '').trim();
                obj[h] = v === '' ? null : (!isNaN(v) ? Number(v) : v === 'true' ? true : v === 'false' ? false : v);
            });
            return obj;
        }).filter(row => Object.values(row).some(v => v !== null));
        return { headers, data };
    }

    function generateJson(file) {
        const space = indentSelect.value === '0' ? undefined : parseInt(indentSelect.value);
        const data = headersOnlyCheckbox.checked ? file.headers : file.data;
        return JSON.stringify(data, null, space);
    }

    function updateUI() {
        if (!state.files.length) {
            emptyPlaceholder.classList.remove('hidden');
            fileList.classList.add('hidden');
            clearAllBtn.classList.add('hidden');
            tabsList.innerHTML = '';
            codeDisplay.innerHTML = '<code><div class="code-placeholder-text">CSV dosyası yükleyin.</div></code>';
            codeLines.innerHTML = '';
            activeFileMeta.classList.add('hidden');
            copyBtn.disabled = true; downloadBtn.disabled = true;
            fileCountSpan.textContent = '0';
            return;
        }
        emptyPlaceholder.classList.add('hidden');
        fileList.classList.remove('hidden');
        clearAllBtn.classList.remove('hidden');
        activeFileMeta.classList.remove('hidden');
        fileCountSpan.textContent = state.files.length;

        // Rebuild file list
        fileList.innerHTML = '';
        state.files.forEach(file => {
            const li = document.createElement('li');
            li.className = `file-item ${file.id === state.activeFileId ? 'active' : ''}`;
            li.innerHTML = `
                <div class="file-info">
                    <span class="file-status-icon">📄</span>
                    <div class="file-details">
                        <span class="file-name">${escapeHtml(file.name)}</span>
                        <span class="file-meta">${formatBytes(file.size)} • ${file.data.length} satır</span>
                    </div>
                </div>
                <button class="remove-file-btn" data-id="${file.id}">✕</button>`;
            li.addEventListener('click', () => { state.activeFileId = file.id; updateUI(); });
            li.querySelector('.remove-file-btn').addEventListener('click', (e) => { e.stopPropagation(); state.files = state.files.filter(f => f.id !== file.id); if (state.activeFileId === file.id) state.activeFileId = state.files[0]?.id || null; updateUI(); });
            fileList.appendChild(li);
        });

        // Rebuild tabs
        tabsList.innerHTML = '';
        state.files.forEach(file => {
            const btn = document.createElement('button');
            btn.className = `tab-btn ${file.id === state.activeFileId ? 'active' : ''}`;
            btn.textContent = file.name;
            btn.addEventListener('click', () => { state.activeFileId = file.id; updateUI(); });
            tabsList.appendChild(btn);
        });

        const activeFile = state.files.find(f => f.id === state.activeFileId);
        if (activeFile) {
            metaRowsCount.innerHTML = `<strong>Dosya:</strong> ${escapeHtml(activeFile.name)} | <strong>Satırlar:</strong> ${activeFile.data.length} | <strong>Kolonlar:</strong> ${activeFile.headers.length}`;
            renderPreview(activeFile);
            copyBtn.disabled = false; downloadBtn.disabled = false;
        }
    }

    function renderPreview(file) {
        const text = generateJson(file);
        codeDisplay.innerHTML = `<code>${syntaxHighlight(escapeHtml(text))}</code>`;
        const lines = text.split('\n').length;
        let html = '';
        for (let i = 1; i <= lines; i++) html += `<div>${i}</div>`;
        codeLines.innerHTML = html;
    }

    function syntaxHighlight(json) {
        return json.replace(/("(\\u[a-zA-Z0-9]{4}|\\[^u]|[^\\"])*"(\s*:)?|\b(true|false|null)\b|-?\d+(?:\.\d*)?(?:[eE][+-]?\d+)?)/g, match => {
            let cls = 'json-number';
            if (/^"/.test(match)) cls = /:$/.test(match) ? 'json-key' : 'json-string';
            else if (/true|false/.test(match)) cls = 'json-boolean';
            else if (/null/.test(match)) cls = 'json-null';
            return `<span class="${cls}">${match}</span>`;
        });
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

document.addEventListener('DOMContentLoaded', () => {
    let state = { files: [], activeFileId: null, filters: [] };
    let filterDebounceTimeout;
    let lastFileListFingerprint = '';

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
    const downloadAllBtn = document.getElementById('download-all-btn');
    const emptyPlaceholder = document.getElementById('empty-placeholder');
    const filterSection = document.getElementById('filter-section');
    const addFilterBtn = document.getElementById('add-filter-btn');
    const filterRulesList = document.getElementById('filter-rules-list');
    const toast = document.getElementById('toast');


    dropzone.addEventListener('dragover', (e) => { e.preventDefault(); dropzone.classList.add('dragover'); });
    dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));
    dropzone.addEventListener('drop', (e) => { e.preventDefault(); dropzone.classList.remove('dragover'); handleFiles(e.dataTransfer.files); });
    dropzone.addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', (e) => { handleFiles(e.target.files); fileInput.value = ''; });

    headersOnlyCheckbox.addEventListener('change', () => {
        if (headersOnlyCheckbox.checked) filterSection.classList.add('hidden');
        else { filterSection.classList.remove('hidden'); renderFilterRules(); }
        const f = state.files.find(f => f.id === state.activeFileId); if (f) renderPreview(f);
    });
    indentSelect.addEventListener('change', () => { const f = state.files.find(f => f.id === state.activeFileId); if (f) renderPreview(f); });
    clearAllBtn.addEventListener('click', () => { state = { files: [], activeFileId: null, filters: [] }; updateUI(); });
    addFilterBtn.addEventListener('click', () => {
        const file = state.files.find(f => f.id === state.activeFileId);
        if (!file) return;
        state.filters.push({ id: Date.now() + '_' + Math.random().toString(36).substr(2,5), column: file.headers[0] || '', operator: 'contains', value: '' });
        renderFilterRules();
        const af = state.files.find(f => f.id === state.activeFileId); if (af) renderPreview(af);
    });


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
        a.href = url; a.download = name + '.json'; a.style.display = 'none';
        document.body.appendChild(a); a.click(); document.body.removeChild(a);
        URL.revokeObjectURL(url);
    });

    downloadAllBtn.addEventListener('click', async () => {
        if (typeof JSZip === 'undefined') { showToast('ZIP kütüphanesi yüklenemedi.', true); return; }
        const zip = new JSZip();
        state.files.forEach(file => {
            let name = file.name.replace(/\.csv$/i, '');
            if (headersOnlyCheckbox.checked) name += '_headers';
            zip.file(name + '.json', generateJson(file));
        });
        const content = await zip.generateAsync({ type: 'blob' });
        const url = URL.createObjectURL(content);
        const a = document.createElement('a');
        a.href = url; a.download = 'csv_to_json_export.zip'; a.style.display = 'none';
        document.body.appendChild(a); a.click(); document.body.removeChild(a);
        URL.revokeObjectURL(url);
        showToast(`${state.files.length} dosya ZIP olarak indirildi!`);
    });

    function handleFiles(files) {
        const validFiles = Array.from(files).filter(f => {
            const n = f.name.toLowerCase();
            return n.endsWith('.csv') || n.endsWith('.docx') || n.endsWith('.doc') || f.type === 'text/csv';
        });
        if (!validFiles.length) { showToast('Please upload valid .csv, .doc or .docx files!', true); return; }

        validFiles.forEach(async (file) => {
            const ext = file.name.substring(file.name.lastIndexOf('.')).toLowerCase();
            const fileId = Date.now() + '_' + Math.random().toString(36).substr(2, 5);

            if (ext === '.csv') {
                const reader = new FileReader();
                reader.onload = (e) => {
                    const parsed = parseCSV(e.target.result);
                    state.files.push({ id: fileId, name: file.name, size: file.size, type: 'csv', headers: parsed.headers, data: parsed.data });
                    if (!state.activeFileId) state.activeFileId = fileId;
                    updateUI();
                };
                reader.readAsText(file, 'UTF-8');
            } else if (ext === '.docx') {
                try {
                    const arrayBuffer = await file.arrayBuffer();
                    const result = await mammoth.convertToHtml({ arrayBuffer });
                    const ts = new TurndownService({ headingStyle: 'atx' });
                    const markdown = ts.turndown(result.value);
                    state.files.push({ id: fileId, name: file.name, size: file.size, type: 'docx', headers: [], data: markdown });
                    if (!state.activeFileId) state.activeFileId = fileId;
                } catch (err) {
                    showToast(file.name + ' okunamadı.', true);
                }
                updateUI();
            } else if (ext === '.doc') {
                try {
                    const formData = new FormData();
                    formData.append('file', file);
                    const res = await fetch('/api/convert-doc', { method: 'POST', body: formData });
                    const json = await res.json();
                    if (!res.ok || !json.success) throw new Error(json.error || 'Server error');
                    state.files.push({ id: fileId, name: file.name, size: file.size, type: 'doc', headers: [], data: json.text });
                    if (!state.activeFileId) state.activeFileId = fileId;
                } catch (err) {
                    showToast(file.name + ': ' + (err.message || 'DOC parse failed.'), true);
                }
                updateUI();
            }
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

    function getFilteredData(file) {
        if (headersOnlyCheckbox.checked) return file.headers;
        if (!state.filters.length) return file.data;
        return file.data.filter(row => state.filters.every(filter => {
            if (!filter.column || !filter.value.trim()) return true;
            const val = row[filter.column]; if (val === null || val === undefined) return false;
            const sv = String(val).toLowerCase(), sf = filter.value.trim().toLowerCase();
            switch (filter.operator) {
                case 'contains': return sv.includes(sf);
                case 'equals': return sv === sf;
                case 'gt': return Number(val) > Number(filter.value);
                case 'lt': return Number(val) < Number(filter.value);
                case 'starts': return sv.startsWith(sf);
                case 'ends': return sv.endsWith(sf);
                default: return true;
            }
        }));
    }

    function generateJson(file) {
        const space = indentSelect.value === '0' ? undefined : parseInt(indentSelect.value);
        return JSON.stringify(getFilteredData(file), null, space);
    }

    function renderFilterRules() {
        const file = state.files.find(f => f.id === state.activeFileId);
        if (!file || headersOnlyCheckbox.checked) { filterSection.classList.add('hidden'); return; }
        filterSection.classList.remove('hidden');
        filterRulesList.innerHTML = '';
        state.filters.forEach(filter => {
            const row = document.createElement('div');
            row.className = 'filter-rule-row';
            row.innerHTML = `
                <select class="filter-select col-select">${file.headers.map(h => `<option value="${escapeHtml(h)}" ${h===filter.column?'selected':''}>${escapeHtml(h)}</option>`).join('')}</select>
                <select class="filter-select op-select">
                    <option value="contains" ${filter.operator==='contains'?'selected':''}>İçerir</option>
                    <option value="equals" ${filter.operator==='equals'?'selected':''}>Eşittir</option>
                    <option value="gt" ${filter.operator==='gt'?'selected':''}>Büyüktür</option>
                    <option value="lt" ${filter.operator==='lt'?'selected':''}>Küçüktür</option>
                    <option value="starts" ${filter.operator==='starts'?'selected':''}>Başlar</option>
                    <option value="ends" ${filter.operator==='ends'?'selected':''}>Biter</option>
                </select>
                <input type="text" class="filter-input" placeholder="Değer..." value="${escapeHtml(filter.value)}">
                <button class="remove-rule-btn">✕</button>`;
            row.querySelector('.col-select').addEventListener('change', e => { filter.column = e.target.value; const f = state.files.find(f => f.id === state.activeFileId); if(f) renderPreview(f); });
            row.querySelector('.op-select').addEventListener('change', e => { filter.operator = e.target.value; const f = state.files.find(f => f.id === state.activeFileId); if(f) renderPreview(f); });
            row.querySelector('.filter-input').addEventListener('input', e => {
                filter.value = e.target.value;
                clearTimeout(filterDebounceTimeout);
                filterDebounceTimeout = setTimeout(() => {
                    const f = state.files.find(f => f.id === state.activeFileId); if(f) renderPreview(f);
                }, 200);
            });
            row.querySelector('.remove-rule-btn').addEventListener('click', () => { state.filters = state.filters.filter(f => f.id !== filter.id); renderFilterRules(); const af = state.files.find(f => f.id === state.activeFileId); if(af) renderPreview(af); });
            filterRulesList.appendChild(row);
        });
    }

    function updateUI() {
        if (!state.files.length) {
            emptyPlaceholder.classList.remove('hidden');
            fileList.classList.add('hidden');
            clearAllBtn.classList.add('hidden');
            filterSection.classList.add('hidden');
            tabsList.innerHTML = '';
            codeDisplay.innerHTML = '<code><div class="code-placeholder-text">CSV dosyası yükleyin.</div></code>';
            codeLines.innerHTML = '';
            activeFileMeta.classList.add('hidden');
            copyBtn.disabled = true; downloadBtn.disabled = true;
            fileCountSpan.textContent = '0'; lastFileListFingerprint = '';
            return;
        }
        emptyPlaceholder.classList.add('hidden');
        fileList.classList.remove('hidden');
        clearAllBtn.classList.remove('hidden');
        activeFileMeta.classList.remove('hidden');
        downloadAllBtn.classList[state.files.length > 1 ? 'remove' : 'add']('hidden');
        fileCountSpan.textContent = state.files.length;

        // Only rebuild DOM if file set changed — prevents flicker
        const fp = state.files.map(f => f.id).join(',');
        if (fp !== lastFileListFingerprint) {
            lastFileListFingerprint = fp;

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
                li.addEventListener('click', () => { state.activeFileId = file.id; state.filters = []; renderFilterRules(); updateUI(); });
                li.querySelector('.remove-file-btn').addEventListener('click', (e) => { e.stopPropagation(); state.files = state.files.filter(f => f.id !== file.id); if (state.activeFileId === file.id) state.activeFileId = state.files[0]?.id || null; state.filters = []; updateUI(); });
                fileList.appendChild(li);
            });

            tabsList.innerHTML = '';
            state.files.forEach(file => {
                const btn = document.createElement('button');
                btn.className = `tab-btn ${file.id === state.activeFileId ? 'active' : ''}`;
                btn.textContent = file.name;
                btn.addEventListener('click', () => { state.activeFileId = file.id; state.filters = []; renderFilterRules(); updateUI(); });
                tabsList.appendChild(btn);
            });
        } else {
            // Just update active states without rebuilding
            fileList.querySelectorAll('.file-item').forEach(li => li.classList.toggle('active', li.querySelector('.remove-file-btn')?.dataset.id === state.activeFileId));
            tabsList.querySelectorAll('.tab-btn').forEach((btn, i) => btn.classList.toggle('active', state.files[i]?.id === state.activeFileId));
        }

        const activeFile = state.files.find(f => f.id === state.activeFileId);
        if (activeFile) {
            metaRowsCount.innerHTML = `<strong>Dosya:</strong> ${escapeHtml(activeFile.name)} | <strong>Satırlar:</strong> ${activeFile.data.length} | <strong>Kolonlar:</strong> ${activeFile.headers.length}`;
            if (!headersOnlyCheckbox.checked) filterSection.classList.remove('hidden');
            renderFilterRules();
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

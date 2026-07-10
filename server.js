const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const os = require('os');

const app = express();
const upload = multer({ dest: os.tmpdir() });

// Serve static files
app.use(express.static(path.join(__dirname)));

// DOC conversion endpoint
app.post('/api/convert-doc', upload.single('file'), async (req, res) => {
    if (!req.file) {
        return res.status(400).json({ success: false, error: 'No file uploaded.' });
    }

    try {
        const WordExtractor = require('word-extractor');
        const extractor = new WordExtractor();
        const extracted = await extractor.extract(req.file.path);
        const text = extracted.getBody();

        // Convert to basic Markdown
        const lines = text.split('\n');
        const markdown = lines
            .map(line => line.trim())
            .filter(line => line.length > 0)
            .join('\n\n');

        res.json({ success: true, text: markdown });
    } catch (err) {
        console.error('DOC extraction error:', err);
        res.status(500).json({ success: false, error: err.message });
    } finally {
        // Clean up temp file
        if (req.file && req.file.path) {
            fs.unlink(req.file.path, () => {});
        }
    }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`Server is running at http://localhost:${PORT}`);
});

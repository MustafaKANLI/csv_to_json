# Universal File Converter

A fast, private, and fully client-side suite of file conversion tools that runs in your browser. With a sleek UI and privacy-first approach, your sensitive data never leaves your local machine (unless converting legacy `.doc` files which uses a local Node.js server).

## 🚀 Available Converters

### 📊 CSV to JSON
Convert spreadsheet data to structured JSON instantly.
- **Multi-file batch conversion**
- **Advanced column filtering** (Contains, Equals, Greater/Less than, Starts/Ends with)
- **Headers-only mode** (Extract column names as a JSON array)
- **Configurable indentation** (2 Spaces, 4 Spaces, Minified)
- **Syntax highlighted preview** with line numbers
- **Download all as ZIP** or individual files

### 📝 Word to Markdown (DOC/DOCX to MD)
Convert Word documents to clean Markdown while preserving headings, lists, and formatting.
- **`.docx` Support**: Converted entirely in your browser using `mammoth.js` and `turndown`.
- **`.doc` Support**: Legacy files are converted locally via the included Node.js server using `word-extractor`.
- **Markdown Live Preview**
- **Download all as ZIP** or individual files

## 💻 Tech Stack

- **Frontend**: Vanilla HTML, CSS, JavaScript
- **Backend**: Node.js, Express (Used strictly as a local server for parsing legacy `.doc` files)
- **Libraries**:
  - `JSZip` (for batch downloads)
  - `mammoth.js` (for `.docx` parsing)
  - `turndown.js` (for HTML to Markdown conversion)
  - `word-extractor` (for Node.js legacy `.doc` support)
- **Design**: Google Fonts (Plus Jakarta Sans, JetBrains Mono), CSS Variables, modern dark theme with glassmorphism.

## 🛠️ Usage & Setup

### Method 1: Client-Side Only (Recommended for CSV & DOCX)
If you only need to convert **CSV** or **DOCX** files, no server is required.
1. Clone or download this repository.
2. Open `index.html` in your web browser.
3. Choose your converter and start dragging and dropping files!

### Method 2: Full Setup (Required for legacy `.doc` support)
To enable support for the older `.doc` Word format, you must run the local Node.js server.
1. Ensure you have [Node.js](https://nodejs.org/) installed.
2. Clone this repository.
3. Open a terminal in the project folder and install dependencies:
   ```bash
   npm install
   ```
4. Start the local server:
   ```bash
   npm start
   ```
5. Open your browser and go to `http://localhost:3000`. You can now convert `.doc` files along with CSV and DOCX!

## 🔒 Privacy Guarantee
This is a **privacy-first** tool.
- When running purely in the browser (Method 1), your files are processed entirely using your device's memory. Nothing is ever uploaded to the internet.
- When using the Node server (Method 2), files are sent only to your own `localhost` for processing and are immediately deleted. No external APIs or remote servers are involved.

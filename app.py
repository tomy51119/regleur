import os
import sys
import sqlite3
import uuid
from datetime import datetime
from flask import Flask, render_template, request, jsonify, send_from_directory
from werkzeug.utils import secure_filename

# --- Chemins compatibles PyInstaller ---
if getattr(sys, 'frozen', False):
    BASE_DIR = sys._MEIPASS
    DATA_DIR = os.path.dirname(sys.executable)
else:
    BASE_DIR = os.path.dirname(os.path.abspath(__file__))
    DATA_DIR = BASE_DIR

DB_PATH = os.path.join(DATA_DIR, 'classeur.db')
UPLOAD_DIR = os.path.join(DATA_DIR, 'uploads')
os.makedirs(UPLOAD_DIR, exist_ok=True)

ALLOWED_EXT = {'png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp'}

app = Flask(__name__,
            template_folder=os.path.join(BASE_DIR, 'templates'),
            static_folder=os.path.join(BASE_DIR, 'static'))
app.config['MAX_CONTENT_LENGTH'] = 16 * 1024 * 1024

# --- Base de donnees ---
def get_db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn

def init_db():
    conn = get_db()
    c = conn.cursor()
    c.execute('''CREATE TABLE IF NOT EXISTS modules (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        nom TEXT NOT NULL UNIQUE,
        ordre INTEGER DEFAULT 0,
        couleur TEXT DEFAULT '#888'
    )''')
    c.execute('''CREATE TABLE IF NOT EXISTS fiches (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        module_id INTEGER NOT NULL,
        onglet INTEGER NOT NULL,
        titre TEXT NOT NULL,
        corps TEXT,
        criticite TEXT,
        auteur TEXT,
        photo TEXT,
        created_at TEXT,
        FOREIGN KEY (module_id) REFERENCES modules(id) ON DELETE CASCADE
    )''')
    # Modules par defaut si table vide
    modules_defaut = [
        ('CO', 0, '#e05d44'),
        ('EVO 5', 1, '#7b68ee'),
        ('CA (General)', 2, '#1d9e75'),
        ('Stacker', 3, '#e8964d'),
        ('Delonca', 4, '#5b8dc0'),
        ('Prehenseur', 5, '#b36a92'),
        ('Poutre', 6, '#6db96d'),
        ('TAI', 7, '#e8c74d'),
        ('Navette', 8, '#7ab8c4'),
        ('Robot', 9, '#c4887a'),
        ('LHR', 10, '#8a6dbf'),
        ('LPP', 11, '#9b7ec8'),
        ('Divers', 12, '#aaa'),
    ]
    existing = c.execute('SELECT COUNT(*) FROM modules').fetchone()[0]
    if existing == 0:
        c.executemany('INSERT INTO modules (nom, ordre, couleur) VALUES (?,?,?)', modules_defaut)
    conn.commit()
    conn.close()

# --- Routes ---
@app.route('/')
def index():
    return render_template('index.html')

@app.route('/uploads/<path:filename>')
def uploaded_file(filename):
    return send_from_directory(UPLOAD_DIR, filename)

# Modules
@app.route('/api/modules', methods=['GET'])
def get_modules():
    conn = get_db()
    rows = conn.execute('SELECT * FROM modules ORDER BY ordre, id').fetchall()
    conn.close()
    return jsonify([dict(r) for r in rows])

@app.route('/api/modules', methods=['POST'])
def add_module():
    data = request.json
    nom = (data.get('nom') or '').strip()
    if not nom:
        return jsonify({'error': 'Nom requis'}), 400
    couleur = data.get('couleur', '#888')
    conn = get_db()
    try:
        ordre = conn.execute('SELECT COALESCE(MAX(ordre),0)+1 FROM modules').fetchone()[0]
        conn.execute('INSERT INTO modules (nom, ordre, couleur) VALUES (?,?,?)', (nom, ordre, couleur))
        conn.commit()
        row = conn.execute('SELECT * FROM modules WHERE nom=?', (nom,)).fetchone()
        conn.close()
        return jsonify(dict(row))
    except sqlite3.IntegrityError:
        conn.close()
        return jsonify({'error': 'Module existant'}), 409

@app.route('/api/modules/<int:mid>', methods=['DELETE'])
def delete_module(mid):
    conn = get_db()
    conn.execute('DELETE FROM modules WHERE id=?', (mid,))
    conn.commit()
    conn.close()
    return jsonify({'ok': True})

# Fiches
@app.route('/api/fiches/<int:module_id>/<int:onglet>', methods=['GET'])
def get_fiches(module_id, onglet):
    conn = get_db()
    rows = conn.execute(
        'SELECT * FROM fiches WHERE module_id=? AND onglet=? ORDER BY id DESC',
        (module_id, onglet)
    ).fetchall()
    conn.close()
    return jsonify([dict(r) for r in rows])

@app.route('/api/fiches', methods=['POST'])
def add_fiche():
    module_id = request.form.get('module_id', type=int)
    onglet = request.form.get('onglet', type=int)
    titre = (request.form.get('titre') or '').strip()
    corps = (request.form.get('corps') or '').strip()
    criticite = request.form.get('criticite') or None
    auteur = (request.form.get('auteur') or 'Regleur').strip()

    if not titre or module_id is None or onglet is None:
        return jsonify({'error': 'Donnees manquantes'}), 400

    photo = None
    if 'photo' in request.files:
        f = request.files['photo']
        if f and f.filename:
            ext = f.filename.rsplit('.', 1)[-1].lower()
            if ext in ALLOWED_EXT:
                fname = str(uuid.uuid4()) + '.' + ext
                f.save(os.path.join(UPLOAD_DIR, fname))
                photo = fname

    now = datetime.now().strftime('%d/%m/%Y %H:%M')
    conn = get_db()
    cur = conn.execute(
        'INSERT INTO fiches (module_id, onglet, titre, corps, criticite, auteur, photo, created_at) VALUES (?,?,?,?,?,?,?,?)',
        (module_id, onglet, titre, corps, criticite, auteur, photo, now)
    )
    fid = cur.lastrowid
    conn.commit()
    row = conn.execute('SELECT * FROM fiches WHERE id=?', (fid,)).fetchone()
    conn.close()
    return jsonify(dict(row))

@app.route('/api/fiches/<int:fid>', methods=['DELETE'])
def delete_fiche(fid):
    conn = get_db()
    row = conn.execute('SELECT photo FROM fiches WHERE id=?', (fid,)).fetchone()
    if row and row['photo']:
        try:
            os.remove(os.path.join(UPLOAD_DIR, row['photo']))
        except Exception:
            pass
    conn.execute('DELETE FROM fiches WHERE id=?', (fid,))
    conn.commit()
    conn.close()
    return jsonify({'ok': True})

# --- After request: headers pour camera/tablette ---
@app.after_request
def add_headers(resp):
    resp.headers['Permissions-Policy'] = 'camera=*'
    resp.headers['Feature-Policy'] = 'camera *'
    return resp

if __name__ == '__main__':
    init_db()
    import webbrowser, threading
    def open_browser():
        import time; time.sleep(1)
        webbrowser.open('http://localhost:5001')
    threading.Thread(target=open_browser, daemon=True).start()
    port = int(os.environ.get('PORT', 5001))
    app.run(host='0.0.0.0', port=port, debug=False)
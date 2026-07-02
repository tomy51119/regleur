# Classeur Regleurs — Verallia Oiry
# README Installation & Deploiement

## Lancement rapide (dev / test)

1. Installer les dependances :
   pip install flask werkzeug

2. Lancer l'app :
   python app.py

3. Ouvrir dans le navigateur :
   http://localhost:5001

   Depuis une tablette sur le meme reseau Wi-Fi :
   http://<IP_DU_PC_SERVEUR>:5001

---

## Packaging Windows (PyInstaller)

1. Installer PyInstaller :
   pip install pyinstaller

2. Construire l'executable :
   pyinstaller classeur_regleurs.spec

3. Le dossier dist/ClasseurRegleurs/ contient tout.
   Copier ce dossier sur le PC serveur atelier.
   Lancer ClasseurRegleurs.exe

4. Les donnees (classeur.db + photos) se creent
   a cote de l'executable (DATA_DIR).

---

## Acces reseau tablette

- Le PC serveur doit etre sur le meme reseau que la tablette.
- Trouver l'IP du PC : ipconfig (Windows) -> IPv4
- Sur la tablette, navigateur -> http://192.168.X.X:5001
- Ajouter l'URL en signet sur l'ecran d'accueil.

---

## Structure des donnees

classeur.db  (SQLite)
  |-- modules  : id, nom, ordre, couleur
  |-- fiches   : id, module_id, onglet(0-3), titre, corps,
                 criticite, auteur, photo, created_at

uploads/  : photos et schemas deposes par les regleurs

---

## Onglets (index 0-3)
  0 = Erreurs / Pannes
  1 = Modes operatoires
  2 = Reglages
  3 = Photos / schemas

---

## Port
  Par defaut : 5001
  Modifier dans app.py ligne finale si necessaire.

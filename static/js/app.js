// ===== ETAT =====
let modules = [];
let activeModuleId = null;
let activeTab = 0;
let tabCounts = [0, 0, 0, 0];
let ficheModalOpen = false;
let lastAuteur = localStorage.getItem('classeur_auteur') || '';

// ===== INIT =====
document.addEventListener('DOMContentLoaded', () => {
  loadModules();
  if (lastAuteur) document.getElementById('mAuteur').value = lastAuteur;
});

// ===== SIDEBAR MOBILE =====
function toggleSidebar() {
  document.getElementById('sidebar').classList.toggle('open');
  document.getElementById('sidebarOverlay').classList.toggle('open');
}

// ===== MODULES =====
async function loadModules() {
  const res = await fetch('/api/modules');
  modules = await res.json();
  renderModules();
}

function renderModules(filter) {
  const list = document.getElementById('moduleList');
  list.innerHTML = '';
  const filtered = filter
    ? modules.filter(m => m.nom.toLowerCase().includes(filter.toLowerCase()))
    : modules;
  filtered.forEach(m => {
    const total = 0;
    const div = document.createElement('div');
    div.className = 'module-item' + (m.id === activeModuleId ? ' active' : '');
    div.dataset.id = m.id;
    div.innerHTML = `
      <span class="module-dot" style="background:${m.couleur}"></span>
      <span style="flex:1">${m.nom}</span>
      <span class="module-count" id="mcnt${m.id}"></span>
    `;
    div.onclick = () => selectModule(m);
    list.appendChild(div);
  });
  // Mettre a jour les totaux affiches
  modules.forEach(m => updateModuleCount(m.id));
}

function filterModules(val) {
  renderModules(val.trim() || null);
}

async function selectModule(m) {
  activeModuleId = m.id;
  activeTab = 0;
  document.getElementById('topbarTitle').textContent = m.nom;
  document.getElementById('tabsBar').style.display = 'flex';
  document.getElementById('addBar').style.display = 'flex';
  document.getElementById('deleteModuleBtn').style.display = 'block';
  renderModules();
  // Fermer sidebar sur mobile
  if (window.innerWidth <= 768) {
    document.getElementById('sidebar').classList.remove('open');
    document.getElementById('sidebarOverlay').classList.remove('open');
  }
  switchTab(0);
  await refreshAllCounts();
}

async function refreshAllCounts() {
  for (let i = 0; i < 4; i++) {
    const res = await fetch(`/api/fiches/${activeModuleId}/${i}`);
    const fiches = await res.json();
    tabCounts[i] = fiches.length;
    document.getElementById('cnt' + i).textContent = fiches.length;
  }
  updateModuleCount(activeModuleId);
}

function updateModuleCount(mid) {
  const el = document.getElementById('mcnt' + mid);
  if (!el) return;
  // On ne peut avoir le total que pour le module actif sans appel supplementaire
  if (mid === activeModuleId) {
    const total = tabCounts.reduce((a, b) => a + b, 0);
    el.textContent = total > 0 ? total : '';
  }
}

function openModuleModal() {
  document.getElementById('mModuleNom').value = '';
  document.getElementById('moduleModalBg').classList.add('open');
  setTimeout(() => document.getElementById('mModuleNom').focus(), 50);
}
function closeModuleModal() {
  document.getElementById('moduleModalBg').classList.remove('open');
}
async function saveModule() {
  const nom = document.getElementById('mModuleNom').value.trim();
  const couleur = document.getElementById('mModuleCouleur').value;
  if (!nom) { document.getElementById('mModuleNom').focus(); return; }
  const res = await fetch('/api/modules', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ nom, couleur })
  });
  if (res.ok) {
    const m = await res.json();
    modules.push(m);
    renderModules();
    closeModuleModal();
    selectModule(m);
    showToast('Module "' + nom + '" cree');
  } else {
    const err = await res.json();
    showToast('Erreur: ' + (err.error || 'inconnu'));
  }
}

async function confirmDeleteModule() {
  const m = modules.find(x => x.id === activeModuleId);
  if (!m) return;
  if (!confirm('Supprimer le module "' + m.nom + '" et toutes ses fiches ?')) return;
  await fetch('/api/modules/' + m.id, { method: 'DELETE' });
  modules = modules.filter(x => x.id !== m.id);
  activeModuleId = null;
  document.getElementById('topbarTitle').textContent = 'Selectionnez un module';
  document.getElementById('tabsBar').style.display = 'none';
  document.getElementById('addBar').style.display = 'none';
  document.getElementById('deleteModuleBtn').style.display = 'none';
  document.getElementById('content').innerHTML = `
    <div class="welcome">
      <div class="welcome-icon">&#9648;</div>
      <div class="welcome-title">Module supprime</div>
    </div>`;
  renderModules();
  showToast('Module supprime');
}

// ===== TABS =====
function switchTab(i) {
  activeTab = i;
  document.querySelectorAll('.tab-btn').forEach((b, idx) => {
    b.classList.toggle('active', idx === i);
  });
  loadFiches();
}

// ===== FICHES =====
async function loadFiches() {
  if (activeModuleId === null) return;
  const res = await fetch(`/api/fiches/${activeModuleId}/${activeTab}`);
  const fiches = await res.json();
  tabCounts[activeTab] = fiches.length;
  document.getElementById('cnt' + activeTab).textContent = fiches.length;
  updateModuleCount(activeModuleId);

  const content = document.getElementById('content');
  if (fiches.length === 0) {
    const labels = ['erreur ou panne', 'mode operatoire', 'reglage', 'photo ou schema'];
    content.innerHTML = `<div class="empty-state"><div class="empty-icon">&#128196;</div><p>Aucune fiche ici.<br>Ajoutez la premiere ${labels[activeTab]} via le champ en bas.</p></div>`;
    return;
  }
  content.innerHTML = `<div class="fiches-grid">${fiches.map(f => renderFiche(f)).join('')}</div>`;
}

function renderFiche(f) {
  const critMap = { high: ['badge-high', 'Critique'], med: ['badge-med', 'Moyenne'], ok: ['badge-ok', 'Info'] };
  const [cls, label] = f.criticite && critMap[f.criticite] ? critMap[f.criticite] : [null, null];
  const badgeHtml = cls ? `<span class="badge-crit ${cls}">${label}</span>` : '';
  const photoHtml = f.photo
    ? `<div class="fiche-photo"><img src="/uploads/${f.photo}" alt="Photo" onclick="openLightbox('/uploads/${f.photo}')" /></div>`
    : '';
  const corpsHtml = f.corps ? `<div class="fiche-corps">${escHtml(f.corps)}</div>` : '';
  return `
    <div class="fiche-card">
      <div class="fiche-top">
        <div class="fiche-title">${escHtml(f.titre)}</div>
        <button class="fiche-delete" onclick="deleteFiche(${f.id})" title="Supprimer">&#128465;</button>
      </div>
      ${corpsHtml}
      ${photoHtml}
      <div class="fiche-footer">
        ${badgeHtml}
        <span class="fiche-meta">${escHtml(f.auteur || '')} — ${escHtml(f.created_at || '')}</span>
      </div>
    </div>`;
}

async function deleteFiche(id) {
  if (!confirm('Supprimer cette fiche ?')) return;
  await fetch('/api/fiches/' + id, { method: 'DELETE' });
  loadFiches();
  showToast('Fiche supprimee');
}

// ===== MODAL FICHE =====
function openFicheModal() {
  const qt = document.getElementById('quickTitle').value.trim();
  document.getElementById('mTitre').value = qt;
  document.getElementById('quickTitle').value = '';
  document.getElementById('mCorps').value = '';
  // criticite : afficher sauf onglet photos et modes op
  const showCrit = activeTab === 0 || activeTab === 2;
  document.getElementById('criticiteSection').style.display = showCrit ? 'block' : 'none';
  // Reset criticite
  const radios = document.querySelectorAll('input[name=crit]');
  radios.forEach((r, i) => r.checked = i === 1);
  // Reset photo
  resetPhotoPreview();
  document.getElementById('mPhoto').value = '';
  // Titre modal
  const titles = ['Nouvelle erreur / panne', 'Nouveau mode operatoire', 'Nouveau reglage', 'Nouvelle photo / schema'];
  document.getElementById('ficheModalTitle').textContent = titles[activeTab];
  // Auteur
  if (lastAuteur) document.getElementById('mAuteur').value = lastAuteur;
  document.getElementById('ficheModalBg').classList.add('open');
  setTimeout(() => document.getElementById('mAuteur').focus(), 50);
}

function closeFicheModal() {
  document.getElementById('ficheModalBg').classList.remove('open');
}

async function saveFiche() {
  const titre = document.getElementById('mTitre').value.trim();
  const auteur = document.getElementById('mAuteur').value.trim();
  if (!titre) { showToast('Titre obligatoire'); document.getElementById('mTitre').focus(); return; }
  if (!auteur) { showToast('Prenom obligatoire'); document.getElementById('mAuteur').focus(); return; }

  lastAuteur = auteur;
  localStorage.setItem('classeur_auteur', auteur);

  const showCrit = activeTab === 0 || activeTab === 2;
  const crit = showCrit ? document.querySelector('input[name=crit]:checked')?.value : null;

  const fd = new FormData();
  fd.append('module_id', activeModuleId);
  fd.append('onglet', activeTab);
  fd.append('titre', titre);
  fd.append('corps', document.getElementById('mCorps').value.trim());
  fd.append('auteur', auteur);
  if (crit) fd.append('criticite', crit);
  const photoFile = document.getElementById('mPhoto').files[0];
  if (photoFile) fd.append('photo', photoFile);

  const res = await fetch('/api/fiches', { method: 'POST', body: fd });
  if (res.ok) {
    closeFicheModal();
    loadFiches();
    showToast('Fiche enregistree');
  } else {
    showToast('Erreur lors de l\'enregistrement');
  }
}

// ===== PHOTO PREVIEW =====
function previewPhoto(input) {
  if (!input.files || !input.files[0]) return;
  const reader = new FileReader();
  reader.onload = e => {
    const zone = document.getElementById('photoPreview');
    zone.className = 'photo-preview-img';
    zone.innerHTML = `
      <img src="${e.target.result}" alt="Apercu" />
      <button onclick="resetPhotoPreview();document.getElementById('mPhoto').value=''" title="Retirer">&#10005;</button>
    `;
  };
  reader.readAsDataURL(input.files[0]);
}

function resetPhotoPreview() {
  const zone = document.getElementById('photoPreview');
  zone.className = 'photo-preview-empty';
  zone.innerHTML = '&#128247; Appuyer pour prendre une photo ou choisir un fichier';
  zone.onclick = () => document.getElementById('mPhoto').click();
}

// ===== LIGHTBOX =====
function openLightbox(src) {
  document.getElementById('lightboxImg').src = src;
  document.getElementById('lightbox').classList.add('open');
}
function closeLightbox() {
  document.getElementById('lightbox').classList.remove('open');
}

// ===== TOAST =====
let toastTimeout;
function showToast(msg) {
  let t = document.getElementById('_toast');
  if (!t) {
    t = document.createElement('div');
    t.id = '_toast';
    t.className = 'toast';
    document.body.appendChild(t);
  }
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => t.classList.remove('show'), 2500);
}

// ===== UTILS =====
function escHtml(str) {
  if (!str) return '';
  return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

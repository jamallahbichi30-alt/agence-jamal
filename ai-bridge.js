// ai-bridge.js — Intégration locale bidirectionnelle entre Immo-Gest et AnythingLLM

(function () {
  const AI_CFG_KEY = 'agence_ai_cfg';
  const AI_DOC_LOC_KEY = 'agence_ai_last_doc_loc';

  let aiCfg = Object.assign(
    {
      baseUrl: 'http://localhost:3001/api/v1',
      workspace: 'immo-gest',
      apiKey: '',
      autoSync: true
    },
    JSON.parse(localStorage.getItem(AI_CFG_KEY) || '{}')
  );

  let aiSyncTimer = null;
  let aiChatHistory = [];

  function saveAiCfg() {
    localStorage.setItem(AI_CFG_KEY, JSON.stringify(aiCfg));
  }

  function aiHeaders() {
    return {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + aiCfg.apiKey.trim()
    };
  }

  /* ---- 1. Communication avec l'API locale AnythingLLM ---- */
  async function pingAnythingLLM() {
    if (!aiCfg.apiKey) return false;
    try {
      const r = await fetch(`${aiCfg.baseUrl}/auth`, { headers: aiHeaders() });
      return r.ok;
    } catch {
      return false;
    }
  }

  async function askAnythingLLM(message, mode = 'chat') {
    if (!aiCfg.apiKey) {
      throw new Error('Configurez votre clé API locale AnythingLLM dans l’onglet Assistant IA.');
    }
    const url = `${aiCfg.baseUrl}/workspace/${encodeURIComponent(aiCfg.workspace)}/chat`;
    const r = await fetch(url, {
      method: 'POST',
      headers: aiHeaders(),
      body: JSON.stringify({
        message,
        mode,
        sessionId: 'immo-gest-local-app'
      })
    });
    if (!r.ok) {
      const errTxt = await r.text().catch(() => '');
      throw new Error(`Erreur AnythingLLM (${r.status}) : ${errTxt || r.statusText}`);
    }
    const data = await r.json();
    return data.textResponse || '';
  }

  /* ---- 2. Export structuré des données D vers la mémoire de l'agent ---- */
  function buildPortfolioSnapshotText() {
    if (typeof D === 'undefined') return '';
    const lines = [
      `ÉTAT DU PORTEFEUILLE IMMO-GEST (Mis à jour le ${new Date().toLocaleString('fr-FR')})`,
      `Résumé : ${D.biens.length} biens, ${D.clients.length} clients, ${D.visites.length} visites, ${(D.offres || []).length} offres, ${(D.relances || []).length} relances.`,
      '\n=== BIENS EN PORTEFEUILLE ==='
    ];

    D.biens.forEach((b) => {
      const proprio = (D.clients.find((c) => c.id === b.proprio) || {}).nom || 'Non renseigné';
      lines.push(
        `- [Bien: ${b.titre || 'Sans titre'}] Type: ${b.type || ''} ${b.sous_type ? '(' + b.sous_type + ')' : ''} | Transaction: ${b.trans || ''} | Prix: ${b.prix ? b.prix + ' MAD' : 'N/C'} | Surface: ${b.surf ? b.surf + ' m²' : 'N/C'} | Ville: ${b.ville || ''} | Adresse/Zone: ${b.adr || ''} | Statut: ${b.statut || ''} | Mandat: ${b.mandat || 'Aucun'} ${b.mfin ? '(fin ' + b.mfin + ')' : ''} | Commission: ${b.taux ? b.taux + '%' : 'N/C'} | Propriétaire: ${proprio}${b.desc ? ' | Description: ' + b.desc.replace(/\n+/g, ' ') : ''}`
      );
    });

    lines.push('\n=== CLIENTS & RECHERCHES ===');
    D.clients.forEach((c) => {
      const roles = Array.isArray(c.role) ? c.role.join(', ') : c.role || '';
      lines.push(
        `- [Client: ${c.nom || 'Sans nom'}] Rôle: ${roles} | Tél: ${c.tel || 'N/C'} | Recherche: ${c.type_rech || 'Indifférent'} ${c.sous_type_rech ? '(' + c.sous_type_rech + ')' : ''} | Budget max: ${c.budget ? c.budget + ' MAD' : 'N/C'} | Surface min: ${c.surfmin ? c.surfmin + ' m²' : 'N/C'} | Villes: ${c.villes_rech || 'N/C'} | Zones: ${c.zone || 'N/C'}${c.notes ? ' | Notes: ' + c.notes.replace(/\n+/g, ' ') : ''}`
      );
    });

    lines.push('\n=== OFFRES & RELANCES EN COURS ===');
    (D.offres || []).forEach((o) => {
      const bien = (D.biens.find((b) => b.id === o.bien) || {}).titre || '';
      const client = (D.clients.find((c) => c.id === o.client) || {}).nom || '';
      lines.push(`- [Offre ${o.date || ''}] Bien: ${bien} | Client: ${client} | Montant: ${o.montant || ''} MAD | Statut: ${o.statut || ''}`);
    });
    (D.relances || []).filter((r) => r.statut === 'À faire').forEach((r) => {
      const client = (D.clients.find((c) => c.id === r.client) || {}).nom || '';
      lines.push(`- [Relance ${r.date || ''}] Client: ${client} | Motif: ${r.motif || ''}`);
    });

    return lines.join('\n');
  }

  async function syncPortfolioToAgent(manual = false) {
    if (!aiCfg.apiKey || (!aiCfg.autoSync && !manual)) return;
    const content = buildPortfolioSnapshotText();
    if (!content) return;

    try {
      if (manual && typeof status === 'function') status('Synchronisation avec l’agent local…');

      const uploadRes = await fetch(`${aiCfg.baseUrl}/document/raw-text`, {
        method: 'POST',
        headers: aiHeaders(),
        body: JSON.stringify({
          textContent: content,
          metadata: {
            title: 'portefeuille-immo-gest-live.txt',
            docSource: 'immo-gest-local',
            updatedAt: new Date().toISOString()
          }
        })
      });

      if (!uploadRes.ok) return;
      const uploadData = await uploadRes.json();
      const newLoc = uploadData?.documents?.[0]?.location;
      if (!newLoc) return;

      const oldLoc = localStorage.getItem(AI_DOC_LOC_KEY);
      const deletes = oldLoc && oldLoc !== newLoc ? [oldLoc] : [];

      const embedRes = await fetch(
        `${aiCfg.baseUrl}/workspace/${encodeURIComponent(aiCfg.workspace)}/update-embeddings`,
        {
          method: 'POST',
          headers: aiHeaders(),
          body: JSON.stringify({ adds: [newLoc], deletes })
        }
      );

      if (embedRes.ok) {
        localStorage.setItem(AI_DOC_LOC_KEY, newLoc);
        if (manual && typeof status === 'function') status('Mémoire de l’agent IA mise à jour');
      }
    } catch {
      if (manual && typeof status === 'function') status('AnythingLLM non détecté en local');
    }
  }

  /* ---- 3. Hook automatique sur la fonction save() existante ---- */
  if (typeof window.save === 'function') {
    const originalSave = window.save;
    window.save = function (...args) {
      const res = originalSave.apply(this, args);
      if (aiCfg.apiKey && aiCfg.autoSync) {
        clearTimeout(aiSyncTimer);
        aiSyncTimer = setTimeout(() => syncPortfolioToAgent(false), 3000);
      }
      return res;
    };
  }

  /* ---- 4. Bouton IA dans la fenêtre d'Annonce (#dA) ---- */
  if (typeof window.annonce === 'function') {
    const originalAnnonce = window.annonce;
    window.annonce = function (b) {
      originalAnnonce.apply(this, arguments);
      const row = document.querySelector('#dA .row');
      if (row && !document.getElementById('aiGenAnnonce')) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.id = 'aiGenAnnonce';
        btn.className = 'btn sec';
        btn.textContent = '✨ Rédiger avec l’IA';
        row.insertBefore(btn, row.firstChild);
      }
      const aiBtn = document.getElementById('aiGenAnnonce');
      if (aiBtn) {
        aiBtn.onclick = async () => {
          const ax = document.getElementById('ax');
          aiBtn.disabled = true;
          const prevLabel = aiBtn.textContent;
          aiBtn.textContent = 'Rédaction…';
          try {
            const prompt = `Rédige une annonce immobilière professionnelle, claire et persuasive en français pour le marché marocain (prête pour WhatsApp et Avito), sans inventer d'informations absentes :\n- Titre : ${b.titre || ''}\n- Type : ${b.type || ''} ${b.sous_type || ''}\n- Transaction : ${b.trans || ''}\n- Ville / Quartier : ${[b.ville, b.adr].filter(Boolean).join(', ')}\n- Surface : ${b.surf ? b.surf + ' m²' : 'Non précisée'}\n- Prix : ${b.prix ? b.prix + ' MAD' : 'Nous consulter'}\n- Notes : ${b.desc || 'Aucune'}\nTermine par les coordonnées : ${document.getElementById('an')?.value || ''} ${document.getElementById('at')?.value || ''} — Immo-Gest.`;
            const reply = await askAnythingLLM(prompt, 'chat');
            if (reply) ax.value = reply;
          } catch (e) {
            alert(e.message);
          } finally {
            aiBtn.disabled = false;
            aiBtn.textContent = prevLabel;
          }
        };
      }
    };
  }

  /* ---- 5. Onglet intégré "Assistant IA" dans la navigation ---- */
  function renderAiTab(m) {
    m.innerHTML = `
      <div class="bar">
        <h2>Assistant IA local <span id="aiBadge" class="tag a">Vérification…</span></h2>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" class="btn sec" id="aiSyncBtn">Synchroniser mes données</button>
          <button type="button" class="btn sec" id="aiCfgToggle">Configuration locale</button>
        </div>
      </div>

      <div id="aiCfgPanel" class="dash-panel" style="margin-bottom:14px;display:${aiCfg.apiKey ? 'none' : 'block'}">
        <h3 style="margin-top:0">Connexion à AnythingLLM (100 % local sur ce Mac)</h3>
        <label>URL locale AnythingLLM</label>
        <input id="aiUrl" value="${esc(aiCfg.baseUrl)}" placeholder="http://localhost:3001/api/v1">
        <label>Identifiant (slug) de l'espace de travail</label>
        <input id="aiWs" value="${esc(aiCfg.workspace)}" placeholder="immo-gest">
        <label>Clé API développeur (Paramètres AnythingLLM > Outils > Clés API développeur)</label>
        <input id="aiKey" type="password" value="${esc(aiCfg.apiKey)}" placeholder="Collez votre clé API locale">
        <label class="role-option" style="margin-top:10px">
          <input type="checkbox" id="aiAuto" ${aiCfg.autoSync ? 'checked' : ''}>
          Synchroniser automatiquement mes fiches biens et clients vers l'agent à chaque modification
        </label>
        <div class="row">
          <button type="button" class="btn" id="aiSaveCfg">Enregistrer et tester</button>
        </div>
      </div>

      <div class="dash-panel" style="margin-bottom:12px">
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px">
          <button type="button" class="btn sec dash-action" data-ai-quick="Analyse mon portefeuille actuel et indique quels clients correspondent le mieux à mes biens disponibles.">Rapprochements clients/biens</button>
          <button type="button" class="btn sec dash-action" data-ai-quick="Rédige des messages WhatsApp personnalisés pour mes relances à faire aujourd'hui.">Préparer mes relances WhatsApp</button>
          <button type="button" class="btn sec dash-action" data-ai-quick="Fais un point rapide sur les mandats arrivant à échéance et les offres en cours.">Bilan mandats & offres</button>
        </div>
        <div id="aiMessages" style="max-height:380px;overflow-y:auto;display:grid;gap:10px;padding:8px;background:var(--bg);border:1px solid var(--bd);border-radius:8px;margin-bottom:10px">
          ${
            aiChatHistory.length
              ? aiChatHistory
                  .map(
                    (msg) =>
                      `<div style="padding:10px 12px;border-radius:8px;background:${msg.role === 'user' ? 'var(--ac2)' : 'var(--sf)'};border:1px solid var(--bd);white-space:pre-wrap"><b>${msg.role === 'user' ? 'Vous' : 'Immo-Gest IA'} :</b>\n${esc(msg.text)}</div>`
                  )
                  .join('')
              : '<div class="empty">Posez une question sur vos biens, vos clients ou demandez la rédaction d’un document.</div>'
          }
        </div>
        <textarea id="aiPrompt" rows="3" placeholder="Ex. : Rédige une proposition commerciale pour le terrain de Had Soualem…"></textarea>
        <div class="row">
          <button type="button" class="btn sec" id="aiClear">Effacer l'historique</button>
          <button type="button" class="btn" id="aiSend">Envoyer à l'agent local</button>
        </div>
      </div>
    `;

    const badge = document.getElementById('aiBadge');
    pingAnythingLLM().then((ok) => {
      if (!badge) return;
      badge.className = ok ? 'tag' : 'tag r';
      badge.textContent = ok ? 'Connecté en local' : 'Hors ligne / Clé manquante';
    });

    document.getElementById('aiCfgToggle').onclick = () => {
      const p = document.getElementById('aiCfgPanel');
      p.style.display = p.style.display === 'none' ? 'block' : 'none';
    };

    document.getElementById('aiSaveCfg').onclick = async () => {
      aiCfg.baseUrl = document.getElementById('aiUrl').value.trim() || 'http://localhost:3001/api/v1';
      aiCfg.workspace = document.getElementById('aiWs').value.trim() || 'immo-gest';
      aiCfg.apiKey = document.getElementById('aiKey').value.trim();
      aiCfg.autoSync = document.getElementById('aiAuto').checked;
      saveAiCfg();
      const ok = await pingAnythingLLM();
      if (ok) {
        await syncPortfolioToAgent(true);
        renderAiTab(m);
      } else {
        alert('Connexion impossible sur ' + aiCfg.baseUrl + '. Vérifiez que AnythingLLM est ouvert et que la clé API est valide.');
      }
    };

    document.getElementById('aiSyncBtn').onclick = () => syncPortfolioToAgent(true);
    document.getElementById('aiClear').onclick = () => {
      aiChatHistory = [];
      renderAiTab(m);
    };

    async function handleSend(text) {
      const q = (text || document.getElementById('aiPrompt').value).trim();
      if (!q) return;
      aiChatHistory.push({ role: 'user', text: q });
      renderAiTab(m);
      const sendBtn = document.getElementById('aiSend');
      sendBtn.disabled = true;
      sendBtn.textContent = 'Réflexion…';
      try {
        const reply = await askAnythingLLM(q, 'chat');
        aiChatHistory.push({ role: 'assistant', text: reply });
      } catch (e) {
        aiChatHistory.push({ role: 'assistant', text: '⚠️ ' + e.message });
      }
      renderAiTab(m);
      const box = document.getElementById('aiMessages');
      if (box) box.scrollTop = box.scrollHeight;
    }

    document.getElementById('aiSend').onclick = () => handleSend();
    m.querySelectorAll('[data-ai-quick]').forEach((btn) => {
      btn.onclick = () => handleSend(btn.dataset.aiQuick);
    });
  }

  /* ---- 6. Hook sur nav() et render() pour injecter l'onglet ---- */
  if (typeof window.nav === 'function') {
    const originalNav = window.nav;
    window.nav = function (...args) {
      originalNav.apply(this, args);
      const navEl = document.getElementById('nav');
      if (navEl && !navEl.querySelector('[data-t="ai"]')) {
        const btn = document.createElement('button');
        btn.dataset.t = 'ai';
        btn.className = typeof tab !== 'undefined' && tab === 'ai' ? 'on' : '';
        btn.textContent = 'Assistant IA';
        navEl.appendChild(btn);
      }
    };
  }

  if (typeof window.render === 'function') {
    const originalRender = window.render;
    window.render = function (...args) {
      if (typeof tab !== 'undefined' && tab === 'ai') {
        window.nav();
        renderAiTab(document.getElementById('main'));
        return;
      }
      return originalRender.apply(this, args);
    };
  }

  if (typeof window.render === 'function') window.render();
})();

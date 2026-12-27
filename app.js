const STORAGE_KEY = 'universal_exe_apk_builder_cfg_v1';
    const WORKFLOW_EXE = 'build.yml';
    const WORKFLOW_APK = 'build-android-apk.yml';

    const state = {
      file: null,
      target: 'both',
      pollingTimer: null,
      isBusy: false,
      cfg: { owner: 'bramhalab1809', repo: 'exe-apk-installer', branch: 'main', token: '' }
    };

    const $ = (id) => document.getElementById(id);

    function showToast(msg, tone = 'info') {
      const el = $('toast');
      const styles = {
        info: 'bg-slate-900 border-indigo-500/40 text-indigo-200',
        success: 'bg-emerald-950 border-emerald-500/50 text-emerald-200',
        error: 'bg-rose-950 border-rose-500/50 text-rose-200'
      };
      el.className = `fixed bottom-5 right-5 z-50 max-w-sm px-4 py-3 rounded-xl text-xs font-semibold shadow-2xl border ${styles[tone] || styles.info}`;
      el.textContent = msg;
      el.classList.remove('hidden');
      clearTimeout(el._t);
      el._t = setTimeout(() => el.classList.add('hidden'), 4200);
    }

    function loadConfig() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          state.cfg = { ...state.cfg, ...parsed };
        }
      } catch { /* ignore storage errors */ }
      $('ghOwner').value = state.cfg.owner;
      $('ghRepo').value = state.cfg.repo;
      $('ghBranch').value = state.cfg.branch;
      $('ghToken').value = state.cfg.token;
      updateConnBadge(Boolean(state.cfg.token));
    }

    function saveConfig() {
      state.cfg = {
        owner: $('ghOwner').value.trim() || 'bramhalab1809',
        repo: $('ghRepo').value.trim() || 'exe-apk-installer',
        branch: $('ghBranch').value.trim() || 'main',
        token: $('ghToken').value.trim()
      };
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state.cfg)); } catch { /* ignore */ }
    }

    function updateConnBadge(connected, label) {
      const b = $('connBadge');
      if (connected) {
        b.className = 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30';
        b.innerHTML = `<span class="w-2 h-2 rounded-full bg-emerald-400"></span><span>${label || 'Connected'}</span>`;
      } else {
        b.className = 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/30';
        b.innerHTML = `<span class="w-2 h-2 rounded-full bg-amber-400"></span><span>${label || 'Token Needed'}</span>`;
      }
    }

    async function ghFetch(path, options = {}) {
      const { owner, repo, token } = state.cfg;
      if (!token) throw new Error('Please paste and save your GitHub Token first.');
      const url = path.startsWith('https://') ? path : `https://api.github.com/repos/${owner}/${repo}${path}`;
      const res = await fetch(url, {
        ...options,
        headers: {
          Accept: 'application/vnd.github+json',
          Authorization: `Bearer ${token}`,
          'X-GitHub-Api-Version': '2022-11-28',
          ...(options.headers || {})
        }
      });
      if (!res.ok) {
        let msg = `GitHub API error (${res.status})`;
        try { const j = await res.json(); if (j.message) msg = j.message; } catch { /* ignore */ }
        throw new Error(msg);
      }
      if (res.status === 204) return null;
      return res.json();
    }

    function fileToBase64(file) {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const str = String(reader.result || '');
          resolve(str.includes(',') ? str.split(',')[1] : str);
        };
        reader.onerror = () => reject(new Error('Failed to read ZIP file.'));
        reader.readAsDataURL(file);
      });
    }

    function setProgress(visible, title = '', pct = 0, detail = '') {
      const box = $('progressBox');
      if (!visible) { box.classList.add('hidden'); return; }
      box.classList.remove('hidden');
      $('progressTitle').textContent = title;
      $('progressPct').textContent = `${pct}%`;
      $('progressBar').style.width = `${pct}%`;
      $('progressDetail').textContent = detail;
    }

    function setSelectedFile(file) {
      if (!file) {
        state.file = null;
        $('dropEmpty').classList.remove('hidden');
        $('dropSelected').classList.add('hidden');
        return;
      }
      if (!file.name.toLowerCase().endsWith('.zip')) {
        showToast('Please select a valid .zip file.', 'error');
        return;
      }
      const mb = (file.size / (1024 * 1024)).toFixed(2);
      state.file = file;
      $('selectedFileName').textContent = file.name;
      $('selectedFileMeta').textContent = `${mb} MB${file.size > 25 * 1024 * 1024 ? ' — Warning: >25 MB may exceed GitHub API upload limit (exclude node_modules)' : ' — Ready to upload'}`;
      $('dropEmpty').classList.add('hidden');
      $('dropSelected').classList.remove('hidden');
    }

    function updateTargetButtons() {
      document.querySelectorAll('.target-btn').forEach((btn) => {
        const active = btn.dataset.target === state.target;
        btn.className = `target-btn px-3 py-2.5 rounded-xl border text-xs font-bold flex flex-col sm:flex-row items-center justify-center gap-1.5 transition ${
          active
            ? 'bg-indigo-600/20 border-indigo-500 text-indigo-200'
            : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
        }`;
      });
      const labels = {
        both: 'Upload ZIP & Build EXE + APK',
        exe: 'Upload ZIP & Build Windows .EXE',
        apk: 'Upload ZIP & Build Android .APK'
      };
      $('startBuildLabel').textContent = labels[state.target];
    }

    async function uploadZipAndDispatch() {
      if (state.isBusy) return;
      saveConfig();
      if (!state.cfg.token) {
        $('settingsPanel').classList.remove('hidden');
        showToast('Please enter & save your GitHub Token first.', 'error');
        return;
      }
      if (!state.file) {
        showToast('Please drop or select a .zip file first.', 'error');
        return;
      }

      state.isBusy = true;
      $('startBuildBtn').disabled = true;

      try {
        const cleanName = state.file.name.replace(/[^a-zA-Z0-9._-]/g, '-');
        setProgress(true, 'Reading ZIP file...', 20, `Preparing ${cleanName} for GitHub upload...`);
        const b64 = await fileToBase64(state.file);

        // Check existing SHA so re-uploads overwrite cleanly
        setProgress(true, 'Checking repository...', 40, `Checking if ${cleanName} already exists in ${state.cfg.repo}...`);
        let existingSha;
        try {
          const existing = await ghFetch(`/contents/${encodeURIComponent(cleanName)}?ref=${encodeURIComponent(state.cfg.branch)}`);
          existingSha = existing?.sha;
        } catch { /* file does not exist yet */ }

        setProgress(true, 'Uploading ZIP to GitHub...', 65, `Uploading ${cleanName} to ${state.cfg.owner}/${state.cfg.repo}...`);
        await ghFetch(`/contents/${encodeURIComponent(cleanName)}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: `Upload ${cleanName} via Universal Builder UI`,
            content: b64,
            branch: state.cfg.branch,
            ...(existingSha ? { sha: existingSha } : {})
          })
        });

        const appName = $('optAppName').value.trim();
        const appId = $('optAppId').value.trim();

        setProgress(true, 'Triggering GitHub Actions...', 88, 'Starting cloud build workflows...');
        const jobs = [];
        if (state.target === 'both' || state.target === 'exe') {
          jobs.push(ghFetch(`/actions/workflows/${WORKFLOW_EXE}/dispatches`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              ref: state.cfg.branch,
              inputs: { zip_file: cleanName, ...(appName ? { artifact_name: `${appName.replace(/[^a-zA-Z0-9_-]/g, '-')}-Windows-EXE` } : {}) }
            })
          }));
        }
        if (state.target === 'both' || state.target === 'apk') {
          jobs.push(ghFetch(`/actions/workflows/${WORKFLOW_APK}/dispatches`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              ref: state.cfg.branch,
              inputs: { zip_file: cleanName, ...(appName ? { app_name: appName } : {}), ...(appId ? { app_id: appId } : {}) }
            })
          }));
        }
        await Promise.all(jobs);

        setProgress(true, 'Build started on GitHub!', 100, 'Live status polling active — download buttons will appear on the right as soon as builds finish (~3–5 min).');
        showToast('ZIP uploaded & builds triggered!', 'success');
        startPolling();
        setTimeout(loadRecentRuns, 2200);
      } catch (err) {
        setProgress(false);
        showToast(err instanceof Error ? err.message : 'Upload or trigger failed.', 'error');
      } finally {
        state.isBusy = false;
        $('startBuildBtn').disabled = false;
      }
    }

    async function downloadArtifact(artifactId, artifactName, btn) {
      const origHtml = btn.innerHTML;
      btn.disabled = true;
      btn.innerHTML = '<span>Downloading...</span>';
      try {
        const { owner, repo, token } = state.cfg;
        const res = await fetch(`https://api.github.com/repos/${owner}/${repo}/actions/artifacts/${artifactId}/zip`, {
          headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json' }
        });
        if (!res.ok) throw new Error(`Download failed (${res.status})`);
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${artifactName}.zip`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        showToast(`Downloaded ${artifactName}.zip`, 'success');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Download error', 'error');
      } finally {
        btn.disabled = false;
        btn.innerHTML = origHtml;
      }
    }

    function formatTimeAgo(iso) {
      const diff = Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 1000));
      if (diff < 60) return `${diff}s ago`;
      if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
      if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
      return `${Math.floor(diff / 86400)}d ago`;
    }

    async function loadRecentRuns() {
      if (!state.cfg.token) return;
      try {
        const data = await ghFetch('/actions/runs?per_page=8');
        const runs = data?.workflow_runs || [];
        const container = $('runsContainer');

        if (!runs.length) {
          container.innerHTML = '<div class="rounded-xl bg-slate-950/70 border border-slate-800 p-5 text-center text-xs text-slate-400">No workflow runs found yet.</div>';
          return;
        }

        let anyActive = false;
        const cards = await Promise.all(runs.map(async (run) => {
          const isRunning = run.status === 'queued' || run.status === 'in_progress';
          if (isRunning) anyActive = true;
          let artifacts = [];
          if (run.conclusion === 'success') {
            try {
              const artRes = await ghFetch(`/actions/runs/${run.id}/artifacts`);
              artifacts = (artRes?.artifacts || []).filter((a) => !a.expired);
            } catch { /* ignore */ }
          }
          return { run, artifacts, isRunning };
        }));

        container.innerHTML = cards.map(({ run, artifacts, isRunning }) => {
          const isApk = /apk|android/i.test(run.name || '');
          const badge = isRunning
            ? '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 animate-bar">Building...</span>'
            : run.conclusion === 'success'
              ? '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">Ready</span>'
              : `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/20 text-rose-300 border border-rose-500/30">${run.conclusion || run.status}</span>`;

          const downloadBtns = artifacts.map((art) => {
            const mb = (art.size_in_bytes / (1024 * 1024)).toFixed(1);
            return `<button type="button" data-art-id="${art.id}" data-art-name="${art.name}" class="dl-art-btn w-full mt-2 py-2 px-3 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white flex items-center justify-center gap-1.5 transition">
              <i data-lucide="download" class="w-3.5 h-3.5"></i>
              <span>Download ${art.name} (${mb} MB)</span>
            </button>`;
          }).join('');

          return `<div class="rounded-xl bg-slate-950/90 border border-slate-800 p-3.5 space-y-2">
            <div class="flex items-start justify-between gap-2">
              <div class="min-w-0">
                <div class="flex items-center gap-1.5">
                  <i data-lucide="${isApk ? 'smartphone' : 'monitor'}" class="w-3.5 h-3.5 ${isApk ? 'text-emerald-400' : 'text-blue-400'} shrink-0"></i>
                  <p class="text-xs font-bold text-white truncate">${run.name}</p>
                </div>
                <p class="text-[11px] text-slate-500 mt-0.5">#${run.run_number} &middot; ${formatTimeAgo(run.created_at)}</p>
              </div>
              <div class="flex items-center gap-1.5 shrink-0">
                ${badge}
                <a href="${run.html_url}" target="_blank" rel="noopener noreferrer" title="View Logs on GitHub" class="p-1 rounded-md text-slate-400 hover:text-white hover:bg-slate-800">
                  <i data-lucide="external-link" class="w-3.5 h-3.5"></i>
                </a>
              </div>
            </div>
            ${downloadBtns}
          </div>`;
        }).join('');

        container.querySelectorAll('.dl-art-btn').forEach((btn) => {
          btn.addEventListener('click', () => downloadArtifact(btn.dataset.artId, btn.dataset.artName, btn));
        });

        if (window.lucide) window.lucide.createIcons();
        if (!anyActive && state.pollingTimer) stopPolling();
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Failed to load runs', 'error');
      }
    }

    function startPolling() {
      stopPolling();
      $('pollIndicator').classList.remove('hidden');
      state.pollingTimer = setInterval(loadRecentRuns, 6000);
    }

    function stopPolling() {
      if (state.pollingTimer) clearInterval(state.pollingTimer);
      state.pollingTimer = null;
      $('pollIndicator').classList.add('hidden');
    }

    // Event bindings
    $('toggleSettingsBtn').addEventListener('click', () => $('settingsPanel').classList.toggle('hidden'));
    $('toggleTokenVis').addEventListener('click', () => {
      const inp = $('ghToken');
      inp.type = inp.type === 'password' ? 'text' : 'password';
    });

    $('saveConnBtn').addEventListener('click', async () => {
      saveConfig();
      if (!state.cfg.token) { showToast('Paste a GitHub token first.', 'error'); return; }
      try {
        const repoData = await ghFetch('');
        updateConnBadge(true, repoData.full_name || 'Connected');
        $('settingsPanel').classList.add('hidden');
        showToast(`Connected to ${repoData.full_name}!`, 'success');
        loadRecentRuns();
      } catch (err) {
        updateConnBadge(false, 'Auth Error');
        showToast(err instanceof Error ? err.message : 'Connection failed', 'error');
      }
    });

    $('clearConnBtn').addEventListener('click', () => {
      $('ghToken').value = '';
      saveConfig();
      updateConnBadge(false, 'Token Needed');
      stopPolling();
      showToast('Token cleared from browser.', 'info');
    });

    const dz = $('dropZone');
    dz.addEventListener('click', (e) => { if (!e.target.closest('#clearFileBtn')) $('zipInput').click(); });
    $('zipInput').addEventListener('change', (e) => setSelectedFile(e.target.files?.[0] || null));
    $('clearFileBtn').addEventListener('click', (e) => { e.stopPropagation(); $('zipInput').value = ''; setSelectedFile(null); });
    ['dragenter', 'dragover'].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.add('drop-active'); }));
    ['dragleave', 'drop'].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.remove('drop-active'); }));
    dz.addEventListener('drop', (e) => setSelectedFile(e.dataTransfer?.files?.[0] || null));

    document.querySelectorAll('.target-btn').forEach((btn) => {
      btn.addEventListener('click', () => { state.target = btn.dataset.target; updateTargetButtons(); });
    });

    $('startBuildBtn').addEventListener('click', uploadZipAndDispatch);
    $('refreshRunsBtn').addEventListener('click', loadRecentRuns);

    // Boot
    loadConfig();
    updateTargetButtons();
    if (state.cfg.token) {
      $('settingsPanel').classList.add('hidden');
      loadRecentRuns();
    }
    if (window.lucide) window.lucide.createIcons();

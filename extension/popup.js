/**
 * ScreenMote Episode Sync - Popup UI Logic
 */

document.addEventListener('DOMContentLoaded', async () => {
  const serverDot = document.getElementById('serverDot');
  const serverLabel = document.getElementById('serverLabel');
  const cardLabel = document.getElementById('cardLabel');
  const seriesTitle = document.getElementById('seriesTitle');
  const episodeLabel = document.getElementById('episodeLabel');
  const statusPill = document.getElementById('statusPill');
  const btnSaveNow = document.getElementById('btnSaveNow');
  const btnAddSite = document.getElementById('btnAddSite');
  const linkOptions = document.getElementById('linkOptions');
  const toast = document.getElementById('toast');

  function showToast(msg) {
    toast.textContent = msg;
    toast.style.display = 'block';
    setTimeout(() => {
      toast.style.display = 'none';
    }, 2500);
  }

  linkOptions.addEventListener('click', (e) => {
    e.preventDefault();
    if (chrome.runtime.openOptionsPage) {
      chrome.runtime.openOptionsPage();
    } else {
      window.open(chrome.runtime.getURL('options.html'));
    }
  });

  const response = await chrome.runtime.sendMessage({ type: 'GET_STATUS' });
  if (!response || !response.ok) {
    seriesTitle.textContent = 'Could not read active tab';
    return;
  }

  const { isEpisode, isPending, watchState, url, title, hostname, settings } = response;

  try {
    const serverUrl = settings.serverUrl.replace(/\/+$/, '');
    const pingRes = await fetch(`${serverUrl}/api/progress`, {
      headers: settings.progressToken ? { 'X-Progress-Token': settings.progressToken } : {}
    });
    if (pingRes.ok) {
      serverDot.classList.add('online');
      serverLabel.textContent = 'Connected';
    } else {
      serverLabel.textContent = `Error (${pingRes.status})`;
    }
  } catch {
    serverLabel.textContent = 'Offline';
  }

  if (isEpisode) {
    cardLabel.textContent = '🎬 Episode Detected';
    if (response.parsed) {
      seriesTitle.textContent = response.parsed.seriesTitle || title || hostname || 'Show Page';
      episodeLabel.textContent = response.parsed.episodeLabel || (url ? new URL(url).pathname : '');
    } else {
      seriesTitle.textContent = title || hostname || 'Show Page';
      episodeLabel.textContent = url ? new URL(url).pathname : '';
    }

    statusPill.style.display = 'inline-block';
    if (watchState?.savedCompleted) {
      statusPill.textContent = '⏭ Episode finished — next episode queued';
    } else if (watchState?.savedCurrent) {
      statusPill.textContent = '✓ Saved to ScreenMote';
    } else if (isPending && watchState) {
      const label = watchState.isExistingSeries ? 'Tracked' : 'New show';
      if (watchState.hasVideo && !watchState.isPlaying) {
        statusPill.textContent = `⏸ ${label}: Waiting for playback (${watchState.watchedSeconds}/${watchState.requiredSeconds}s)`;
      } else {
        statusPill.textContent = `⏱ ${label}: ${watchState.watchedSeconds}/${watchState.requiredSeconds}s watched`;
      }
    } else {
      statusPill.textContent = '✓ Tracking active';
    }

    btnSaveNow.style.display = 'block';
    btnSaveNow.addEventListener('click', async () => {
      btnSaveNow.disabled = true;
      btnSaveNow.textContent = 'Saving...';
      const saveRes = await chrome.runtime.sendMessage({ type: 'SAVE_NOW' });
      if (saveRes && saveRes.ok) {
        statusPill.textContent = '✓ Saved to ScreenMote';
        showToast('Episode progress saved!');
      } else {
        showToast('Failed to save progress.');
      }
      btnSaveNow.disabled = false;
      btnSaveNow.textContent = '🔖 Save Episode Now';
    });
  } else {
    cardLabel.textContent = 'Active Page';
    seriesTitle.textContent = hostname || 'Unknown Page';
    episodeLabel.textContent = 'Not currently enabled for auto-sync.';

    if (hostname && !hostname.startsWith('chrome') && !hostname.startsWith('localhost')) {
      btnAddSite.style.display = 'block';
      btnAddSite.textContent = `➕ Enable "${hostname}"`;
      btnAddSite.addEventListener('click', async () => {
        try {
          await chrome.permissions.request({
            origins: [`*://*.${hostname}/*`]
          });
        } catch {
          // ignore
        }

        const addRes = await chrome.runtime.sendMessage({
          type: 'ADD_CUSTOM_SITE',
          domain: hostname
        });

        if (addRes && addRes.ok) {
          showToast(`"${hostname}" added to custom sync sites!`);
          btnAddSite.style.display = 'none';
          setTimeout(() => window.location.reload(), 800);
        }
      });
    }
  }
});

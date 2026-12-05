// ==========================================================================
// KORVUS (by NightRaven) - App Orchestrator, Profiles, Auth & Catalog (v3.0)
// ==========================================================================

let customExerciseMediaDataUrl = null;

async function fetchCatalogFromAPI() {
  try {
    const res = await apiFetch('/api/exercises');
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data) && data.length > 0) {
        DEFAULT_EXERCISES_CATALOG.length = 0;
        data.forEach(ex => {
          const mapped = (typeof DEFAULT_GUIDE_MAPPING !== 'undefined') ? DEFAULT_GUIDE_MAPPING[ex.id] : null;
          if (mapped) {
            ex.guideSlug = ex.guideSlug || mapped.guideSlug;
            ex.alternatives = (ex.alternatives && ex.alternatives.length) ? ex.alternatives : mapped.alternatives;
          }
          DEFAULT_EXERCISES_CATALOG.push(ex);
        });
        localStorage.setItem('gym_catalog_cache', JSON.stringify(DEFAULT_EXERCISES_CATALOG));
        renderCatalog();
        setupCatalogFilter();
      }
    }
  } catch (e) {
    const cached = safeJsonParse(localStorage.getItem('gym_catalog_cache'), null);
    if (Array.isArray(cached) && cached.length > 0) {
      DEFAULT_EXERCISES_CATALOG.length = 0;
      cached.forEach(ex => {
        const mapped = (typeof DEFAULT_GUIDE_MAPPING !== 'undefined') ? DEFAULT_GUIDE_MAPPING[ex.id] : null;
        if (mapped) {
          ex.guideSlug = ex.guideSlug || mapped.guideSlug;
          ex.alternatives = (ex.alternatives && ex.alternatives.length) ? ex.alternatives : mapped.alternatives;
        }
        DEFAULT_EXERCISES_CATALOG.push(ex);
      });
    }
  }
}

document.addEventListener('DOMContentLoaded', () => {
  loadStorageData();
  fetchCatalogFromAPI();
  setupProfileUI();
  setupAddExerciseModal();
  setupPlateCalculatorModal();
  setupRoutineEditorEvents();
  setupTemplatePresets();
  setupNavigation();
  setupExerciseGuideModalUI();
  setupGlobalModalDismiss();
  setupPushNotificationsUI();
  refreshCurrentProfileUI();

  if ('serviceWorker' in navigator) {
    let refreshing = false;

    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!refreshing) {
        refreshing = true;
        window.location.reload();
      }
    });

    navigator.serviceWorker.register('sw.js').then(reg => {
      reg.update();

      const showUpdateToast = (worker) => {
        const toast = document.getElementById('pwaUpdateToast');
        const btnReload = document.getElementById('btnReloadPWA');
        if (toast && btnReload) {
          toast.classList.remove('hidden');
          btnReload.onclick = () => {
            worker.postMessage({ type: 'SKIP_WAITING', action: 'skipWaiting' });
          };
        }
      };

      reg.addEventListener('updatefound', () => {
        const newWorker = reg.installing;
        if (newWorker) {
          newWorker.addEventListener('statechange', () => {
            if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
              showUpdateToast(newWorker);
            }
          });
        }
      });

      if (reg.waiting && navigator.serviceWorker.controller) {
        showUpdateToast(reg.waiting);
      }
    }).catch(err => console.log('SW registration failed:', err));
  }

  window.addEventListener('online', () => {
    showToast('Conexión restablecida. Sincronizando datos...', 'info');
    syncToCloudDatabase();
  });
});

function closeModalElement(modal) {
  if (!modal) return;
  if (modal.id === 'exerciseGuideModal') {
    closeExerciseGuide();
  } else if (modal.id === 'exerciseTimerModal') {
    clearInterval(currentExTimerInterval);
    modal.classList.add('hidden');
  } else if (modal.id === 'customConfirmModal') {
    const btnCancel = document.getElementById('btnConfirmCancel');
    if (btnCancel) btnCancel.click();
  } else {
    modal.classList.add('hidden');
  }
}

function setupGlobalModalDismiss() {
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      const openModals = document.querySelectorAll('.modal-overlay:not(.hidden)');
      openModals.forEach(closeModalElement);
    }
  });

  document.querySelectorAll('.modal-overlay').forEach(modal => {
    modal.addEventListener('click', (e) => {
      if (e.target === modal) {
        closeModalElement(modal);
      }
    });
  });
}

// --- Custom Exercise Media Processing (PNG/JPEG/WebP compressed, GIF <= 1.5MB) ---
function processCustomExerciseMediaFile(file) {
  return new Promise((resolve, reject) => {
    if (!file) {
      resolve(null);
      return;
    }
    const allowedTypes = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
    if (!allowedTypes.includes(file.type)) {
      reject(new Error('Formato no soportado. Usa PNG, JPEG, WebP o GIF.'));
      return;
    }

    if (file.type === 'image/gif') {
      if (file.size > 1_500_000) {
        reject(new Error('El GIF supera 1.5 MB. Elige un GIF más ligero.'));
        return;
      }
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error('No se pudo leer el GIF.'));
      reader.readAsDataURL(file);
      return;
    }

    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const maxSide = 512;
        let w = img.width;
        let h = img.height;
        if (w > maxSide || h > maxSide) {
          const ratio = Math.min(maxSide / w, maxSide / h);
          w = Math.round(w * ratio);
          h = Math.round(h * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        let dataUrl = canvas.toDataURL('image/webp', 0.82);
        if (!dataUrl.startsWith('data:image/webp')) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.84);
        }
        resolve(dataUrl);
      };
      img.onerror = () => reject(new Error('Imagen no válida.'));
      img.src = ev.target.result;
    };
    reader.onerror = () => reject(new Error('No se pudo leer la imagen.'));
    reader.readAsDataURL(file);
  });
}

function setupAddExerciseModal() {
  const btnOpen = document.getElementById('btnOpenAddExerciseModal');
  const btnClose = document.getElementById('btnCloseAddExerciseModal');
  const modal = document.getElementById('addExerciseModal');
  const btnSubmit = document.getElementById('btnSubmitNewExercise');
  const mediaInput = document.getElementById('newExMediaInput');
  const mediaPreview = document.getElementById('newExMediaPreview');
  const btnClearMedia = document.getElementById('btnClearNewExMedia');

  if (!btnOpen || !modal) return;

  const resetMediaState = () => {
    customExerciseMediaDataUrl = null;
    if (mediaInput) mediaInput.value = '';
    if (mediaPreview) {
      mediaPreview.src = '';
      mediaPreview.classList.add('hidden');
    }
    if (btnClearMedia) btnClearMedia.classList.add('hidden');
  };

  btnOpen.onclick = () => {
    resetMediaState();
    modal.classList.remove('hidden');
  };
  if (btnClose) btnClose.onclick = () => modal.classList.add('hidden');
  if (btnClearMedia) btnClearMedia.onclick = resetMediaState;

  if (mediaInput) {
    mediaInput.onchange = async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      try {
        const dataUrl = await processCustomExerciseMediaFile(file);
        customExerciseMediaDataUrl = dataUrl;
        if (mediaPreview && dataUrl) {
          mediaPreview.src = dataUrl;
          mediaPreview.classList.remove('hidden');
        }
        if (btnClearMedia && dataUrl) btnClearMedia.classList.remove('hidden');
      } catch (err) {
        resetMediaState();
        showToast(err.message || 'No se pudo procesar la imagen.', 'error');
      }
    };
  }

  if (btnSubmit) {
    btnSubmit.onclick = async () => {
      const name = document.getElementById('newExName').value.trim();
      const category = document.getElementById('newExCategory').value;
      const equipment = document.getElementById('newExEquipment').value.trim() || 'General';
      const defaultSets = parseInt(document.getElementById('newExSets').value, 10) || 3;
      const defaultReps = parseInt(document.getElementById('newExReps').value, 10) || 12;

      if (!name) {
        showToast('Por favor ingresa el nombre del ejercicio.', 'error');
        return;
      }

      const payload = {
        name,
        category,
        equipment,
        defaultSets,
        defaultReps,
        unit: 'reps',
        imageUrl: customExerciseMediaDataUrl || null
      };

      // Local-first if guest or offline
      const token = localStorage.getItem(STORAGE_KEYS.JWT_TOKEN);
      if (isGuestProfile(appState.activeProfileId) || !token || !navigator.onLine) {
        const localEx = Object.assign({}, payload, { id: 'ex_local_' + Date.now() });
        DEFAULT_EXERCISES_CATALOG.push(localEx);
        localStorage.setItem('gym_catalog_cache', JSON.stringify(DEFAULT_EXERCISES_CATALOG));
        renderCatalog();
        modal.classList.add('hidden');
        document.getElementById('newExName').value = '';
        resetMediaState();
        showToast(`Ejercicio "${localEx.name}" guardado en tu catálogo local.`, 'success');
        return;
      }

      try {
        btnSubmit.disabled = true;
        btnSubmit.textContent = 'Guardando...';
        const res = await apiFetch('/api/exercises', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });

        btnSubmit.disabled = false;
        btnSubmit.textContent = 'Guardar Ejercicio en Base de Datos';

        if (res.ok) {
          const newEx = await res.json();
          DEFAULT_EXERCISES_CATALOG.push(newEx);
          localStorage.setItem('gym_catalog_cache', JSON.stringify(DEFAULT_EXERCISES_CATALOG));
          renderCatalog();
          modal.classList.add('hidden');
          document.getElementById('newExName').value = '';
          resetMediaState();
          showToast(`Ejercicio "${newEx.name}" añadido a la base de datos.`, 'success');
        } else {
          const errData = await res.json().catch(() => ({}));
          showToast(errData.detail || 'Error al guardar el ejercicio.', 'error');
        }
      } catch (err) {
        btnSubmit.disabled = false;
        btnSubmit.textContent = 'Guardar Ejercicio en Base de Datos';
        showToast('Error de conexión con el servidor.', 'error');
      }
    };
  }
}

function refreshCurrentProfileUI() {
  updateHeaderProfilePill();
  renderWeeklyStreak();
  setupRoutineDropdowns();
  setupCatalogFilter();
  renderCatalog();
  renderHistory();
  renderRoutinesList();

  if (typeof initAnalytics === 'function') {
    initAnalytics();
  }

  const workoutActiveScreen = document.getElementById('workoutActiveScreen');
  const workoutStartScreen = document.getElementById('workoutStartScreen');
  const headerStatus = document.getElementById('headerStatus');
  const statusText = document.getElementById('statusText');

  if (appState.activeSession) {
    resumeActiveSessionUI();
  } else {
    if (workoutActiveScreen) workoutActiveScreen.classList.add('hidden');
    if (workoutStartScreen) workoutStartScreen.classList.remove('hidden');
    if (headerStatus) headerStatus.style.borderColor = 'rgba(56, 189, 248, 0.25)';
    if (statusText) statusText.textContent = 'Listo';
  }
}

// --- Multi-Profile UI Setup & Handlers ---
function setupProfileUI() {
  setupProfileModalEvents();
  setupBackupExportImportHandlers();
  setupProfileHeroEditing();
  setupLogoutHandler();
  setupAccountSecurityHandlers();
  setupAuthHandlers();
}

function setupProfileModalEvents() {
  const btnProfileSelect = document.getElementById('btnProfileSelect');
  const profileModal = document.getElementById('profileModal');
  const btnCloseProfileModal = document.getElementById('btnCloseProfileModal');

  if (btnProfileSelect && profileModal) {
    btnProfileSelect.addEventListener('click', () => {
      renderProfilesModal();
      profileModal.classList.remove('hidden');
    });
  }

  if (btnCloseProfileModal && profileModal) {
    btnCloseProfileModal.addEventListener('click', () => {
      profileModal.classList.add('hidden');
    });
  }
}

function setupBackupExportImportHandlers() {
  const btnExportBackup = document.getElementById('btnExportBackup');
  const btnImportBackup = document.getElementById('btnImportBackup');
  const importFileInput = document.getElementById('importFileInput');
  const profileModal = document.getElementById('profileModal');

  if (btnExportBackup) {
    btnExportBackup.onclick = () => {
      const backupData = {
        appName: 'KORVUS',
        brand: 'NightRaven',
        version: '3.0',
        exportDate: new Date().toISOString(),
        profiles: appState.profiles,
        activeProfileId: appState.activeProfileId,
        profileDataMap: {}
      };

      appState.profiles.forEach(p => {
        const pId = p.id;
        backupData.profileDataMap[pId] = {
          routines: safeJsonParse(localStorage.getItem(STORAGE_KEYS.routines(pId)), []),
          weightsHistory: safeJsonParse(localStorage.getItem(STORAGE_KEYS.weightsHistory(pId)), {}),
          workoutHistory: safeJsonParse(localStorage.getItem(STORAGE_KEYS.workoutHistory(pId)), []),
          activeSession: safeJsonParse(localStorage.getItem(STORAGE_KEYS.activeSession(pId)), null),
          exerciseNotes: safeJsonParse(localStorage.getItem(STORAGE_KEYS.exerciseNotes(pId)), {})
        };
      });

      const blob = new Blob([JSON.stringify(backupData, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `korvus_backup_${toLocalIsoDate(new Date())}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('Copia de seguridad JSON exportada.', 'success');
    };
  }

  if (btnImportBackup && importFileInput) {
    btnImportBackup.onclick = () => importFileInput.click();

    importFileInput.onchange = (e) => {
      const file = e.target.files[0];
      if (!file) return;

      const reader = new FileReader();
      reader.onload = (event) => {
        try {
          const data = JSON.parse(event.target.result);
          if (!data.profiles || !data.profileDataMap) {
            showToast('Archivo de respaldo no válido.', 'error');
            return;
          }

          appState.profiles = data.profiles;
          saveProfiles();

          Object.keys(data.profileDataMap).forEach(pId => {
            const pData = data.profileDataMap[pId];
            if (pData.routines) localStorage.setItem(STORAGE_KEYS.routines(pId), JSON.stringify(pData.routines));
            if (pData.weightsHistory) localStorage.setItem(STORAGE_KEYS.weightsHistory(pId), JSON.stringify(pData.weightsHistory));
            if (pData.workoutHistory) localStorage.setItem(STORAGE_KEYS.workoutHistory(pId), JSON.stringify(pData.workoutHistory));
            if (pData.activeSession) localStorage.setItem(STORAGE_KEYS.activeSession(pId), JSON.stringify(pData.activeSession));
            if (pData.exerciseNotes) localStorage.setItem(STORAGE_KEYS.exerciseNotes(pId), JSON.stringify(pData.exerciseNotes));
          });

          if (data.activeProfileId) {
            appState.activeProfileId = data.activeProfileId;
            localStorage.setItem(STORAGE_KEYS.ACTIVE_PROFILE_ID, data.activeProfileId);
          }

          loadActiveProfileData();
          refreshCurrentProfileUI();
          if (profileModal) profileModal.classList.add('hidden');
          showToast('Copia de seguridad restaurada con éxito.', 'success');
        } catch (err) {
          showToast('Error al leer el archivo JSON de respaldo.', 'error');
        }
      };
      reader.readAsText(file);
    };
  }
}

async function syncUserProfileToCloud(name, avatar) {
  const pId = appState.activeProfileId;
  const savedUserJson = localStorage.getItem(STORAGE_KEYS.USER_ACCOUNT);
  if (savedUserJson) {
    const u = safeJsonParse(savedUserJson, null);
    if (u) {
      if (name) u.name = name;
      if (avatar) u.avatar = avatar;
      localStorage.setItem(STORAGE_KEYS.USER_ACCOUNT, JSON.stringify(u));
    }
  }

  if (!isGuestProfile(pId) && localStorage.getItem(STORAGE_KEYS.JWT_TOKEN)) {
    try {
      await apiFetch(`/api/user/profile/${pId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, avatar })
      });
    } catch (err) {
      console.log('Error syncing profile to cloud:', err);
    }
  }
}

function setupProfileHeroEditing() {
  const profileHeroAvatar = document.getElementById('profileHeroAvatar');
  const avatarPickerGrid = document.getElementById('avatarPickerGrid');
  const editProfileNameInput = document.getElementById('editProfileNameInput');
  const btnSaveProfileName = document.getElementById('btnSaveProfileName');

  if (profileHeroAvatar && avatarPickerGrid) {
    profileHeroAvatar.onclick = () => {
      avatarPickerGrid.classList.toggle('hidden');
    };

    avatarPickerGrid.querySelectorAll('.emoji-picker-item').forEach(item => {
      item.onclick = () => {
        const emoji = item.getAttribute('data-emoji');
        const activeProfile = appState.profiles.find(p => p.id === appState.activeProfileId);
        if (activeProfile) {
          activeProfile.avatar = emoji;
          saveProfiles();
          syncUserProfileToCloud(null, emoji);
          updateHeaderProfilePill();
          if (profileHeroAvatar) profileHeroAvatar.textContent = emoji;
          showToast('Avatar actualizado.', 'success');
        }
        avatarPickerGrid.classList.add('hidden');
      };
    });
  }

  if (btnSaveProfileName && editProfileNameInput) {
    btnSaveProfileName.onclick = () => {
      const newName = editProfileNameInput.value.trim();
      if (!newName) return;
      const activeProfile = appState.profiles.find(p => p.id === appState.activeProfileId);
      if (activeProfile) {
        activeProfile.name = newName;
        saveProfiles();
        syncUserProfileToCloud(newName, null);
        updateHeaderProfilePill();
        showToast('Nombre de perfil actualizado.', 'success');
      }
    };
  }
}

function setupLogoutHandler() {
  const btnLogout = document.getElementById('btnLogout');
  if (btnLogout) {
    btnLogout.onclick = async () => {
      const confirmed = await showConfirmModal({
        title: 'Cerrar Sesión',
        message: '¿Deseas cerrar sesión en esta cuenta? Tus datos locales se conservarán.',
        confirmText: 'Cerrar Sesión',
        danger: true
      });
      if (confirmed) {
        localStorage.removeItem(STORAGE_KEYS.JWT_TOKEN);
        localStorage.removeItem(STORAGE_KEYS.USER_ACCOUNT);
        appState.activeProfileId = 'prof_guest';
        localStorage.setItem(STORAGE_KEYS.ACTIVE_PROFILE_ID, 'prof_guest');
        loadActiveProfileData();
        refreshCurrentProfileUI();
        renderProfilesModal();
        showToast('Sesión cerrada. Modo Invitado activo.', 'info');
      }
    };
  }
}

function setupAccountSecurityHandlers() {
  const btnToggle = document.getElementById('btnToggleAccountSecurity');
  const panel = document.getElementById('accountSecurityPanel');
  const chevron = document.getElementById('accountSecurityChevron');
  const changeForm = document.getElementById('changePasswordForm');
  const deleteForm = document.getElementById('deleteAccountForm');
  const currentPwInput = document.getElementById('currentPasswordInput');
  const newPwInput = document.getElementById('newPasswordInput');
  const confirmPwInput = document.getElementById('confirmNewPasswordInput');
  const btnChangePw = document.getElementById('btnSubmitChangePassword');
  const deletePwInput = document.getElementById('deleteAccountPasswordInput');
  const btnDeleteAcc = document.getElementById('btnDeleteAccount');
  const profileModal = document.getElementById('profileModal');

  if (btnToggle && panel) {
    btnToggle.onclick = () => {
      const isHidden = panel.classList.toggle('hidden');
      btnToggle.setAttribute('aria-expanded', String(!isHidden));
      if (chevron) chevron.textContent = isHidden ? '▾' : '▲';
    };
  }

  if (changeForm) {
    changeForm.onsubmit = async (e) => {
      e.preventDefault();
      if (btnChangePw && btnChangePw.disabled) return;

      const pId = appState.activeProfileId;
      if (isGuestProfile(pId) || !localStorage.getItem(STORAGE_KEYS.JWT_TOKEN)) {
        showToast('Inicia sesión para cambiar tu contraseña.', 'error');
        return;
      }

      const currentPassword = currentPwInput ? currentPwInput.value : '';
      const newPassword = newPwInput ? newPwInput.value : '';
      const confirmPassword = confirmPwInput ? confirmPwInput.value : '';

      if (!currentPassword || !newPassword || !confirmPassword) {
        showToast('Completa todos los campos de contraseña.', 'error');
        return;
      }
      if (newPassword.length < 6) {
        showToast('La nueva contraseña debe tener al menos 6 caracteres.', 'error');
        return;
      }
      if (newPassword !== confirmPassword) {
        showToast('Las nuevas contraseñas no coinciden.', 'error');
        return;
      }
      if (newPassword === currentPassword) {
        showToast('La nueva contraseña debe ser diferente a la actual.', 'error');
        return;
      }

      try {
        if (btnChangePw) {
          btnChangePw.disabled = true;
          btnChangePw.textContent = 'Actualizando...';
        }
        const res = await apiFetch(`/api/user/password/${pId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ currentPassword, newPassword })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          showToast(data.detail || 'No se pudo actualizar la contraseña.', 'error');
          return;
        }

        if (currentPwInput) currentPwInput.value = '';
        if (newPwInput) newPwInput.value = '';
        if (confirmPwInput) confirmPwInput.value = '';
        if (panel) panel.classList.add('hidden');
        if (btnToggle) btnToggle.setAttribute('aria-expanded', 'false');
        if (chevron) chevron.textContent = '▾';
        showToast('Contraseña actualizada correctamente.', 'success');
      } catch (err) {
        showToast('Error de conexión al actualizar la contraseña.', 'error');
      } finally {
        if (btnChangePw) {
          btnChangePw.disabled = false;
          btnChangePw.textContent = 'Actualizar Contraseña';
        }
      }
    };
  }

  if (deleteForm) {
    deleteForm.onsubmit = async (e) => {
      e.preventDefault();
      if (btnDeleteAcc && btnDeleteAcc.disabled) return;

      const pId = appState.activeProfileId;
      if (isGuestProfile(pId) || !localStorage.getItem(STORAGE_KEYS.JWT_TOKEN)) {
        showToast('No hay una cuenta en la nube activa.', 'error');
        return;
      }

      const currentPassword = deletePwInput ? deletePwInput.value : '';
      if (!currentPassword) {
        showToast('Ingresa tu contraseña actual para confirmar la eliminación.', 'error');
        return;
      }

      const confirmed = await showConfirmModal({
        title: 'Eliminar Cuenta Permanentemente',
        message: 'Esta acción borrará tu cuenta, rutinas e historial de la nube y de este dispositivo. No se puede deshacer.',
        confirmText: 'Sí, Eliminar Cuenta',
        danger: true
      });
      if (!confirmed) return;

      try {
        if (btnDeleteAcc) {
          btnDeleteAcc.disabled = true;
          btnDeleteAcc.textContent = 'Eliminando...';
        }
        const res = await apiFetch(`/api/user/account/${pId}`, {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ currentPassword })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          showToast(data.detail || 'No se pudo eliminar la cuenta.', 'error');
          return;
        }

        localStorage.removeItem(STORAGE_KEYS.routines(pId));
        localStorage.removeItem(STORAGE_KEYS.weightsHistory(pId));
        localStorage.removeItem(STORAGE_KEYS.workoutHistory(pId));
        localStorage.removeItem(STORAGE_KEYS.activeSession(pId));
        localStorage.removeItem(STORAGE_KEYS.exerciseNotes(pId));
        localStorage.removeItem(STORAGE_KEYS.activeRoutineId(pId));

        appState.profiles = (appState.profiles || []).filter(p => p.id !== pId);
        saveProfiles();
        localStorage.removeItem(STORAGE_KEYS.JWT_TOKEN);
        localStorage.removeItem(STORAGE_KEYS.USER_ACCOUNT);
        appState.activeProfileId = 'prof_guest';
        localStorage.setItem(STORAGE_KEYS.ACTIVE_PROFILE_ID, 'prof_guest');

        if (deletePwInput) deletePwInput.value = '';
        loadActiveProfileData();
        refreshCurrentProfileUI();
        renderProfilesModal();
        if (profileModal) profileModal.classList.add('hidden');
        showToast('Cuenta eliminada permanentemente.', 'info');
      } catch (err) {
        showToast('Error de conexión al eliminar la cuenta.', 'error');
      } finally {
        if (btnDeleteAcc) {
          btnDeleteAcc.disabled = false;
          btnDeleteAcc.textContent = 'Eliminar Cuenta Permanentemente';
        }
      }
    };
  }
}

function setupAuthHandlers() {
  const tabAuthLogin = document.getElementById('tabAuthLogin');
  const tabAuthRegister = document.getElementById('tabAuthRegister');
  const tabAuthGuest = document.getElementById('tabAuthGuest');

  const authFormSection = document.getElementById('authFormSection');
  const authFormFields = document.getElementById('authFormFields');
  const guestModeSection = document.getElementById('guestModeSection');
  const authRegisterAvatarGroup = document.getElementById('authRegisterAvatarGroup');

  const authName = document.getElementById('authName');
  const authEmail = document.getElementById('authEmail');
  const authPassword = document.getElementById('authPassword');
  const btnSubmitAuth = document.getElementById('btnSubmitAuth');
  const btnContinueAsGuest = document.getElementById('btnContinueAsGuest');
  const authStatusMessage = document.getElementById('authStatusMessage');
  const profileModal = document.getElementById('profileModal');

  let currentAuthMode = 'login';
  let selectedRegisterEmoji = '👤';

  if (tabAuthLogin && tabAuthRegister && tabAuthGuest) {
    tabAuthLogin.onclick = () => {
      currentAuthMode = 'login';
      tabAuthLogin.classList.add('active');
      tabAuthRegister.classList.remove('active');
      tabAuthGuest.classList.remove('active');

      authFormSection.classList.remove('hidden');
      guestModeSection.classList.add('hidden');
      authName.classList.add('hidden');
      authRegisterAvatarGroup.classList.add('hidden');
      if (authPassword) authPassword.autocomplete = 'current-password';
      btnSubmitAuth.textContent = 'Iniciar Sesión con JWT';
      if (authStatusMessage) authStatusMessage.textContent = '';
    };

    tabAuthRegister.onclick = () => {
      currentAuthMode = 'register';
      tabAuthRegister.classList.add('active');
      tabAuthLogin.classList.remove('active');
      tabAuthGuest.classList.remove('active');

      authFormSection.classList.remove('hidden');
      guestModeSection.classList.add('hidden');
      authName.classList.remove('hidden');
      authRegisterAvatarGroup.classList.remove('hidden');
      if (authPassword) authPassword.autocomplete = 'new-password';
      btnSubmitAuth.textContent = 'Registrar Cuenta en Nube';
      if (authStatusMessage) authStatusMessage.textContent = '';
    };

    tabAuthGuest.onclick = () => {
      currentAuthMode = 'guest';
      tabAuthGuest.classList.add('active');
      tabAuthLogin.classList.remove('active');
      tabAuthRegister.classList.remove('active');

      authFormSection.classList.add('hidden');
      guestModeSection.classList.remove('hidden');
      if (authStatusMessage) authStatusMessage.textContent = '';
    };
  }

  const authRegisterEmojiPicker = document.getElementById('authRegisterEmojiPicker');
  if (authRegisterEmojiPicker) {
    authRegisterEmojiPicker.querySelectorAll('.emoji-picker-item').forEach(item => {
      item.onclick = () => {
        authRegisterEmojiPicker.querySelectorAll('.emoji-picker-item').forEach(i => i.classList.remove('selected'));
        item.classList.add('selected');
        selectedRegisterEmoji = item.getAttribute('data-emoji');
      };
    });
  }

  if (btnContinueAsGuest) {
    btnContinueAsGuest.onclick = () => {
      appState.activeProfileId = 'prof_guest';
      localStorage.setItem(STORAGE_KEYS.ACTIVE_PROFILE_ID, 'prof_guest');
      loadActiveProfileData();
      refreshCurrentProfileUI();
      if (profileModal) profileModal.classList.add('hidden');
      showToast('Modo Invitado activo.', 'info');
    };
  }

  if (authFormFields) {
    authFormFields.onsubmit = async (e) => {
      if (e && typeof e.preventDefault === 'function') e.preventDefault();
      if (btnSubmitAuth && btnSubmitAuth.disabled) return;
      const email = authEmail.value.trim();
      const password = authPassword.value.trim();
      const name = authName.value.trim();
      const isRegister = (currentAuthMode === 'register');

      if (!email || !password) {
        showToast('Por favor ingresa tu correo y contraseña.', 'error');
        return;
      }

      if (isRegister && !name) {
        showToast('Por favor ingresa tu nombre completo.', 'error');
        return;
      }

      if (isRegister && password.length < 6) {
        showToast('La contraseña debe tener al menos 6 caracteres.', 'error');
        return;
      }

      const endpoint = isRegister ? '/api/auth/register' : '/api/auth/login';
      const bodyPayload = isRegister
        ? { email, password, name, avatar: selectedRegisterEmoji }
        : { email, password };

      try {
        btnSubmitAuth.disabled = true;
        btnSubmitAuth.textContent = 'Procesando...';

        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(bodyPayload)
        });

        const data = await res.json();
        btnSubmitAuth.disabled = false;
        btnSubmitAuth.textContent = isRegister ? 'Registrar Cuenta en Nube' : 'Iniciar Sesión con JWT';

        if (!res.ok) {
          showToast(data.detail || 'Error en la autenticación.', 'error');
          return;
        }

        if (data.token) {
          localStorage.setItem(STORAGE_KEYS.JWT_TOKEN, data.token);
          if (data.user) {
            localStorage.setItem(STORAGE_KEYS.USER_ACCOUNT, JSON.stringify(data.user));
            const userProfile = {
              id: data.user.id,
              name: data.user.name,
              avatar: data.user.avatar || selectedRegisterEmoji
            };

            if (!appState.profiles.some(p => p.id === userProfile.id)) {
              appState.profiles.push(userProfile);
            }
            saveProfiles();
            switchProfile(userProfile.id);
          }

          if (authStatusMessage) {
            authStatusMessage.style.color = '#00e676';
            authStatusMessage.textContent = isRegister ? 'Cuenta creada. Sincronizando...' : 'Sesión iniciada. Sincronizando...';
          }
          showToast(isRegister ? 'Cuenta creada con éxito.' : 'Sesión iniciada.', 'success');
          setTimeout(() => {
            if (profileModal) profileModal.classList.add('hidden');
            if (authStatusMessage) authStatusMessage.textContent = '';
            renderProfilesModal();
          }, 800);
        }
      } catch (err) {
        btnSubmitAuth.disabled = false;
        btnSubmitAuth.textContent = isRegister ? 'Registrar Cuenta en Nube' : 'Iniciar Sesión con JWT';
        showToast('Error conectando con el servidor de autenticación.', 'error');
      }
    };
  }
}

function updateHeaderProfilePill() {
  const activeProfileAvatar = document.getElementById('activeProfileAvatar');
  const activeProfileName = document.getElementById('activeProfileName');
  const activeProfile = appState.profiles.find(p => p.id === appState.activeProfileId) || appState.profiles[0];
  if (activeProfileAvatar && activeProfile) activeProfileAvatar.textContent = activeProfile.avatar;
  if (activeProfileName && activeProfile) activeProfileName.textContent = activeProfile.name;
}

function renderProfilesModal() {
  const loggedInDashboard = document.getElementById('loggedInDashboard');
  const authGatewayContainer = document.getElementById('authGatewayContainer');

  const savedUserJson = localStorage.getItem(STORAGE_KEYS.USER_ACCOUNT);
  const jwtToken = localStorage.getItem(STORAGE_KEYS.JWT_TOKEN);
  const user = safeJsonParse(savedUserJson, null);

  if (user && jwtToken) {
    if (loggedInDashboard) loggedInDashboard.classList.remove('hidden');
    if (authGatewayContainer) authGatewayContainer.classList.add('hidden');

    const activeProfile = appState.profiles.find(p => p.id === appState.activeProfileId) || { avatar: '👤', name: user.name };
    const profileHeroAvatar = document.getElementById('profileHeroAvatar');
    const editProfileNameInput = document.getElementById('editProfileNameInput');
    const userEmailDisplay = document.getElementById('userEmailDisplay');
    const profileWorkoutCount = document.getElementById('profileWorkoutCount');

    if (profileHeroAvatar) profileHeroAvatar.textContent = activeProfile.avatar || '👤';
    if (editProfileNameInput) editProfileNameInput.value = activeProfile.name || user.name;
    if (userEmailDisplay) userEmailDisplay.textContent = user.email || '';
    if (profileWorkoutCount) profileWorkoutCount.textContent = appState.workoutHistory ? appState.workoutHistory.length : 0;

    const changePwEmailHidden = document.getElementById('changePwEmailHidden');
    const deleteAccEmailHidden = document.getElementById('deleteAccEmailHidden');
    const securityPanel = document.getElementById('accountSecurityPanel');
    const btnToggleSecurity = document.getElementById('btnToggleAccountSecurity');
    const securityChevron = document.getElementById('accountSecurityChevron');
    if (changePwEmailHidden) changePwEmailHidden.value = user.email || '';
    if (deleteAccEmailHidden) deleteAccEmailHidden.value = user.email || '';
    if (securityPanel) securityPanel.classList.add('hidden');
    if (btnToggleSecurity) btnToggleSecurity.setAttribute('aria-expanded', 'false');
    if (securityChevron) securityChevron.textContent = '▾';
    ['currentPasswordInput', 'newPasswordInput', 'confirmNewPasswordInput', 'deleteAccountPasswordInput'].forEach(fid => {
      const inp = document.getElementById(fid);
      if (inp) inp.value = '';
    });
  } else {
    if (loggedInDashboard) loggedInDashboard.classList.add('hidden');
    if (authGatewayContainer) authGatewayContainer.classList.remove('hidden');
  }
}

function switchProfile(profileId) {
  if (appState.activeProfileId === profileId) return;

  appState.activeProfileId = profileId;
  localStorage.setItem(STORAGE_KEYS.ACTIVE_PROFILE_ID, profileId);

  clearInterval(appState.sessionTimerInterval);
  clearInterval(appState.restTimer.intervalId);
  const restTimerBanner = document.getElementById('restTimerBanner');
  if (restTimerBanner) restTimerBanner.classList.add('hidden');

  loadActiveProfileData();
  refreshCurrentProfileUI();
}

// --- Tab Navigation ---
function setupNavigation() {
  const navItems = document.querySelectorAll('.nav-item');
  const tabContents = document.querySelectorAll('.tab-content');

  navItems.forEach(item => {
    item.addEventListener('click', () => {
      const targetTab = item.getAttribute('data-tab');

      navItems.forEach(n => n.classList.remove('active'));
      tabContents.forEach(t => t.classList.remove('active'));

      item.classList.add('active');
      const targetEl = document.getElementById(targetTab);
      if (targetEl) targetEl.classList.add('active');

      if (targetTab === 'tab-analytics' && typeof initAnalytics === 'function') {
        setTimeout(() => {
          initAnalytics();
        }, CONFIG.CHART_REFLOW_DELAY_MS);
      }
    });
  });
}

// --- Exercises Catalog View & Filtering ---
function setupCatalogFilter() {
  const filterPills = document.querySelectorAll('#categoryFilters .filter-pill');
  const catalogSearch = document.getElementById('catalogSearch');

  filterPills.forEach(pill => {
    pill.onclick = () => {
      filterPills.forEach(p => p.classList.remove('active'));
      pill.classList.add('active');
      renderCatalog(pill.getAttribute('data-cat'), catalogSearch ? catalogSearch.value : '');
    };
  });

  if (catalogSearch) {
    catalogSearch.oninput = (e) => {
      const activePill = document.querySelector('#categoryFilters .filter-pill.active');
      const activeCat = activePill ? activePill.getAttribute('data-cat') : 'ALL';
      renderCatalog(activeCat, e.target.value);
    };
  }
}

function renderCatalog(category = 'ALL', searchQuery = '') {
  const catalogList = document.getElementById('catalogList');
  if (!catalogList) return;
  catalogList.innerHTML = '';

  const filtered = DEFAULT_EXERCISES_CATALOG.filter(ex => {
    const matchesCat = (category === 'ALL') || (ex.category.toLowerCase() === category.toLowerCase());
    const matchesSearch = ex.name.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCat && matchesSearch;
  });

  if (filtered.length === 0) {
    catalogList.innerHTML = '<div style="color: var(--text-muted); font-size: 13px; text-align: center; padding: 20px;">No se encontraron ejercicios en esta categoría.</div>';
    return;
  }

  filtered.forEach(ex => {
    const lastHistory = appState.weightsHistory ? appState.weightsHistory[ex.id] : null;
    const lastWeightStr = (lastHistory && lastHistory.weight !== undefined) ? `${lastHistory.weight} ${lastHistory.unit || 'kg'}` : 'Sin registro de peso';
    const equipment = ex.equipment || 'General';
    const guideInfo = (typeof getGuideExercise === 'function')
      ? getGuideExercise(ex.guideSlug || ex.id || ex.name)
      : { slug: 'bench-press' };
    const thumbSlug = (guideInfo && guideInfo.slug) ? guideInfo.slug : 'bench-press';
    const thumbSrc = ex.imageUrl ? ex.imageUrl : `assets/exercises/${escapeHTML(thumbSlug)}/frame-1.svg`;

    const card = document.createElement('div');
    card.className = 'card exercise-catalog-card';
    card.style.cssText = 'margin-bottom: 12px; display: flex; flex-direction: column; gap: 8px; padding: 14px 16px;';

    card.innerHTML = `
      <div style="display: flex; justify-content: space-between; align-items: center; gap: 10px;">
        <div style="display: flex; align-items: center; gap: 12px; min-width: 0;">
          <div class="catalog-svg-thumb" title="Ver animación o imagen de ${escapeHTML(ex.name)}">
            <img src="${thumbSrc}" alt="Ilustración de ${escapeHTML(ex.name)}" loading="lazy" />
          </div>
          <div style="min-width: 0;">
            <strong style="font-size: 15px; color: var(--nr-on-dark); display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${escapeHTML(ex.name)}</strong>
            <div style="display: flex; gap: 6px; margin-top: 5px; flex-wrap: wrap;">
              <span class="badge badge-${escapeHTML(slugifyCategory(ex.category))}">${escapeHTML(ex.category)}</span>
              <span class="badge" style="background: rgba(255, 255, 255, 0.08); color: var(--text-muted); border: 1px solid var(--border-color);">${escapeHTML(equipment)}</span>
            </div>
          </div>
        </div>
        <button type="button" class="btn btn-secondary btn-sm btn-view-guide" style="font-size: 11px; padding: 5px 10px; border-color: var(--accent-cyan); color: var(--accent-cyan); background: rgba(56, 189, 248, 0.08); border-radius: 12px; font-weight: 700; display: flex; align-items: center; gap: 4px; flex-shrink: 0;">
          ${uiIcon('eye', 13)} Guía
        </button>
      </div>
      <div class="mono-num" style="font-size: 11px; color: var(--text-muted); display: flex; justify-content: space-between; align-items: center; background: rgba(0,0,0,0.25); padding: 6px 10px; border-radius: var(--radius-sm); border: 1px solid rgba(255, 255, 255, 0.05);">
        <span>Carga: <strong style="color: var(--nr-on-dark);">${escapeHTML(lastWeightStr)}</strong></span>
        <span>Base: ${ex.defaultSets || 3} × ${ex.defaultReps || 12} ${escapeHTML(ex.unit || 'reps')}</span>
      </div>
    `;

    const openGuideHandler = () => openExerciseGuide(ex.id || ex.guideSlug || ex.name);
    const btnGuide = card.querySelector('.btn-view-guide');
    const thumbBox = card.querySelector('.catalog-svg-thumb');
    if (btnGuide) btnGuide.onclick = openGuideHandler;
    if (thumbBox) thumbBox.onclick = openGuideHandler;

    catalogList.appendChild(card);
  });
}

const API_BASE_URL = 'http://localhost:8080/api';
const INTERESTS_ENDPOINT = `${API_BASE_URL}/interesses`;
const PETS_ENDPOINT = `${API_BASE_URL}/pets`;
const USER_INTERESTS_ENDPOINT = `${API_BASE_URL}/usuarios/me/interesses`;

const ROLE_ADMIN = 'ROLE_ADMIN';
const ROLE_ONG = 'ROLE_ONG';
const ROLE_USER = 'ROLE_USER';

const selectors = {
    loadingMessage: document.getElementById('loadingMessage'),
    errorMessage: document.getElementById('errorMessage'),
    successMessage: document.getElementById('successMessage'),
    interestsList: document.getElementById('interestsList'),
    emptyState: document.getElementById('emptyState'),
    petFilter: document.getElementById('petFilter'),
    statusFilter: document.getElementById('statusFilter'),
    userFilter: document.getElementById('userFilter'),
    resetFilters: document.getElementById('resetFilters'),
    toggleTheme: document.getElementById('toggleTheme'),
    logoutButton: document.getElementById('logoutButton'),
    modal: document.getElementById('petModal'),
    modalBackdrop: document.getElementById('modalBackdrop'),
    closeModal: document.getElementById('closeModal'),
    modalDetails: document.getElementById('modalDetails'),
    modalSubtitle: document.getElementById('modalSubtitle'),
    page: document.querySelector('.interests')
};

const interestTemplate = document.getElementById('interestCardTemplate');

const state = {
    interests: [],
    filteredInterests: [],
    pets: [],
    token: '',
    role: ROLE_USER,
    debounceTimer: null
};

const escapeHtml = (value = '') => {
    return value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
};

const formatDate = (raw) => {
    if (!raw) return 'Data não informada';
    try {
        const date = new Date(raw);
        return date.toLocaleDateString('pt-BR', { year: 'numeric', month: 'long', day: 'numeric' });
    } catch (error) {
        return raw;
    }
};

const clearMessages = () => {
    selectors.errorMessage.hidden = true;
    selectors.successMessage.hidden = true;
    selectors.errorMessage.textContent = '';
    selectors.successMessage.textContent = '';
};

const showLoading = (message = 'Carregando interesses...') => {
    selectors.loadingMessage.textContent = message;
    selectors.loadingMessage.hidden = false;
    selectors.page.setAttribute('aria-busy', 'true');
};

const hideLoading = () => {
    selectors.loadingMessage.hidden = true;
    selectors.page.setAttribute('aria-busy', 'false');
};

const showError = (message) => {
    selectors.errorMessage.textContent = message;
    selectors.errorMessage.hidden = false;
};

const showSuccess = (message) => {
    selectors.successMessage.textContent = message;
    selectors.successMessage.hidden = false;
    setTimeout(() => {
        selectors.successMessage.hidden = true;
    }, 4000);
};

const readAuthContext = () => {
    state.token = localStorage.getItem('mybuddy:token') || '';
    state.role = localStorage.getItem('mybuddy:role') || ROLE_USER;
};

const buildHeaders = () => {
    const headers = new Headers({ 'Content-Type': 'application/json' });
    if (state.token) {
        headers.append('Authorization', `Bearer ${state.token}`);
    }
    return headers;
};

const mergeHeaders = (incomingHeaders = {}) => {
    const baseHeaders = buildHeaders();
    const merged = new Headers(baseHeaders);

    const headersEntries = incomingHeaders instanceof Headers
        ? incomingHeaders.entries()
        : Object.entries(incomingHeaders);

    for (const [key, value] of headersEntries) {
        merged.set(key, value);
    }

    return merged;
};

const fetchJson = async (url, options = {}) => {
    const { headers, ...rest } = options;
    const response = await fetch(url, {
        ...rest,
        headers: mergeHeaders(headers)
    });

    if (!response.ok) {
        const errorText = await response.text();
        throw new Error(errorText || 'Erro inesperado ao comunicar com a API.');
    }

    if (response.status === 204) {
        return null;
    }

    return response.json();
};

const loadPets = async () => {
    try {
        const pets = await fetchJson(PETS_ENDPOINT);
        state.pets = Array.isArray(pets) ? pets : [];
        populatePetFilter();
    } catch (error) {
        console.error('Erro ao carregar pets:', error);
    }
};

const populatePetFilter = () => {
    selectors.petFilter.innerHTML = '<option value="">Todos os pets</option>';
    state.pets.forEach((pet) => {
        const option = document.createElement('option');
        option.value = pet.id;
        option.textContent = pet.nome || `Pet #${pet.id}`;
        selectors.petFilter.appendChild(option);
    });
};

const loadInterests = async () => {
    showLoading();
    clearMessages();
    try {
        readAuthContext();
        const endpoint = [ROLE_ADMIN, ROLE_ONG].includes(state.role) ? INTERESTS_ENDPOINT : USER_INTERESTS_ENDPOINT;
        const interests = await fetchJson(endpoint);
        state.interests = Array.isArray(interests) ? interests : [];
        applyFilters();
    } catch (error) {
        console.error('Erro ao carregar interesses:', error);
        showError('Não foi possível carregar os interesses no momento. Tente novamente.');
    } finally {
        hideLoading();
    }
};

const applyFilters = () => {
    const petId = selectors.petFilter.value;
    const status = selectors.statusFilter.value;
    const userName = selectors.userFilter.value.trim().toLowerCase();

    state.filteredInterests = state.interests.filter((interest) => {
        const matchesPet = !petId || String(interest.pet?.id) === petId;
        const matchesStatus = !status || interest.status === status;
        const interestUserName = (interest.usuario?.nome || '').toLowerCase();
        const matchesUser = !userName || interestUserName.includes(userName);
        return matchesPet && matchesStatus && matchesUser;
    });

    renderInterests();
};

const debounceFilter = () => {
    if (state.debounceTimer) {
        clearTimeout(state.debounceTimer);
    }
    state.debounceTimer = setTimeout(applyFilters, 300);
};

const createInterestCard = (interest) => {
    const clone = interestTemplate.content.firstElementChild.cloneNode(true);
    const titleEl = clone.querySelector('.interest-card__title');
    const metaEl = clone.querySelector('.interest-card__meta');
    const statusEl = clone.querySelector('.interest-card__status');
    const userEl = clone.querySelector('.interest-card__user');
    const messageEl = clone.querySelector('.interest-card__message');
    const detailsButton = clone.querySelector('.interest-card__button--details');
    const actionsContainer = clone.querySelector('.interest-card__actions');
    const approveButton = clone.querySelector('.interest-card__button--approve');
    const rejectButton = clone.querySelector('.interest-card__button--reject');

    const petName = escapeHtml(interest.pet?.nome || 'Pet não informado');
    titleEl.textContent = petName;
    metaEl.textContent = `Interessado em ${formatDate(interest.criadoEm)}`;
    statusEl.textContent = interest.status || 'STATUS INDEFINIDO';
    statusEl.dataset.status = interest.status || '';

    const userName = escapeHtml(interest.usuario?.nome || 'Usuário não identificado');
    userEl.textContent = `Usuário: ${userName}`;

    const mensagem = escapeHtml(interest.mensagem || 'Sem mensagem.');
    messageEl.textContent = `Mensagem: ${mensagem}`;

    detailsButton.addEventListener('click', () => openPetModal(interest.pet?.id));

    if ([ROLE_ADMIN, ROLE_ONG].includes(state.role) && interest.status === 'PENDENTE') {
        actionsContainer.hidden = false;
        approveButton.addEventListener('click', () => updateInterestStatus(interest.id, 'APROVADO'));
        rejectButton.addEventListener('click', () => updateInterestStatus(interest.id, 'REJEITADO'));
    }

    return clone;
};

const renderInterests = () => {
    selectors.interestsList.innerHTML = '';

    if (!state.filteredInterests.length) {
        selectors.emptyState.hidden = false;
        return;
    }

    selectors.emptyState.hidden = true;
    const fragment = document.createDocumentFragment();
    state.filteredInterests.forEach((interest) => {
        fragment.appendChild(createInterestCard(interest));
    });
    selectors.interestsList.appendChild(fragment);
};

const updateInterestStatus = async (interestId, newStatus) => {
    showLoading('Atualizando status...');
    clearMessages();
    try {
        await fetchJson(`${INTERESTS_ENDPOINT}/${interestId}/status`, {
            method: 'PUT',
            body: JSON.stringify({ status: newStatus })
        });
        showSuccess(`Interesse ${newStatus.toLowerCase()} com sucesso!`);
        await loadInterests();
    } catch (error) {
        console.error('Erro ao atualizar status:', error);
        showError('Não foi possível atualizar o status. Tente novamente.');
    } finally {
        hideLoading();
    }
};

const openPetModal = async (petId) => {
    if (!petId) {
        showError('Não foi possível carregar os dados do pet.');
        return;
    }

    showLoading('Carregando pet...');
    try {
        const pet = await fetchJson(`${PETS_ENDPOINT}/${petId}`);
        populateModal(pet);
        toggleModal(true);
    } catch (error) {
        console.error('Erro ao carregar pet:', error);
        showError('Não foi possível carregar os dados do pet.');
    } finally {
        hideLoading();
    }
};

const populateModal = (pet) => {
    selectors.modalSubtitle.textContent = pet?.raca ? `Raça: ${pet.raca}` : 'Raça não informada';
    selectors.modalDetails.innerHTML = '';

    const details = [
        { label: 'Nome', value: pet?.nome },
        { label: 'Idade', value: pet?.idade ? `${pet.idade} anos` : 'Não informada' },
        { label: 'Porte', value: pet?.porte },
        { label: 'Sexo', value: pet?.sexo },
        { label: 'Peso', value: pet?.peso ? `${pet.peso} kg` : 'Não informado' },
        { label: 'Descrição', value: pet?.descricao }
    ];

    details.forEach((item) => {
        const dt = document.createElement('dt');
        dt.textContent = item.label;
        const dd = document.createElement('dd');
        dd.textContent = item.value || 'Não informado';
        selectors.modalDetails.append(dt, dd);
    });
};

const toggleModal = (shouldOpen) => {
    selectors.modal.hidden = !shouldOpen;
    document.body.style.overflow = shouldOpen ? 'hidden' : '';
};

const handleThemeToggle = () => {
    const root = document.documentElement;
    root.classList.toggle('theme-dark');
    root.classList.toggle('theme-light');
};

const handleResetFilters = () => {
    selectors.petFilter.value = '';
    selectors.statusFilter.value = '';
    selectors.userFilter.value = '';
    applyFilters();
};

const handleLogout = () => {
    localStorage.removeItem('mybuddy:token');
    localStorage.removeItem('mybuddy:role');
    window.location.href = '/login';
};

const bindEvents = () => {
    selectors.petFilter.addEventListener('change', applyFilters);
    selectors.statusFilter.addEventListener('change', applyFilters);
    selectors.userFilter.addEventListener('input', debounceFilter);
    selectors.resetFilters.addEventListener('click', handleResetFilters);
    selectors.toggleTheme.addEventListener('click', handleThemeToggle);
    selectors.logoutButton.addEventListener('click', handleLogout);
    selectors.modalBackdrop.addEventListener('click', () => toggleModal(false));
    selectors.closeModal.addEventListener('click', () => toggleModal(false));
    window.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && !selectors.modal.hidden) {
            toggleModal(false);
        }
    });
};

const init = async () => {
    bindEvents();
    readAuthContext();

    if (!state.token) {
        showError('Sessão expirada. Faça login novamente.');
        hideLoading();
        return;
    }

    await Promise.all([loadPets(), loadInterests()]);
    hideLoading();
};

document.addEventListener('DOMContentLoaded', init);

/**
 * Основная логика приложения прогноза погоды
 */

import { getWeatherForecast, searchCities, getCityNameByCoordinates } from './api.js';
import { saveAppState, loadAppState, getInitialState } from './storage.js';

// Состояние приложения
let appState = getInitialState();

// Элементы DOM
const elements = {
    currentLocationSection: null,
    currentLocationCard: null,
    currentLocationTitle: null,
    currentLocationContent: null,
    currentLocationLoading: null,
    additionalCitiesSection: null,
    citiesList: null,
    addCityBtn: null,
    refreshBtn: null,
    addCityModal: null,
    cityForm: null,
    cityInput: null,
    citySuggestions: null,
    cityInputError: null,
    closeModalBtn: null,
    cancelCityBtn: null,
    submitCityBtn: null
};

// Таймер для debounce автодополнения
let autocompleteTimer = null;
let selectedSuggestionIndex = -1;
let currentCitySuggestions = [];

/**
 * Инициализация приложения
 */
function init() {
    initializeElements();
    setupEventListeners();
    loadSavedState();
}

/**
 * Инициализация элементов DOM
 */
function initializeElements() {
    elements.currentLocationSection = document.getElementById('currentLocationSection');
    elements.currentLocationCard = document.getElementById('currentLocationCard');
    elements.currentLocationTitle = document.getElementById('currentLocationTitle');
    elements.currentLocationContent = document.getElementById('currentLocationContent');
    elements.currentLocationLoading = document.getElementById('currentLocationLoading');
    elements.additionalCitiesSection = document.getElementById('additionalCitiesSection');
    elements.citiesList = document.getElementById('citiesList');
    elements.addCityBtn = document.getElementById('addCityBtn');
    elements.refreshBtn = document.getElementById('refreshBtn');
    elements.addCityModal = document.getElementById('addCityModal');
    elements.cityForm = document.getElementById('cityForm');
    elements.cityInput = document.getElementById('cityInput');
    elements.citySuggestions = document.getElementById('citySuggestions');
    elements.cityInputError = document.getElementById('cityInputError');
    elements.closeModalBtn = document.getElementById('closeModalBtn');
    elements.cancelCityBtn = document.getElementById('cancelCityBtn');
    elements.submitCityBtn = document.getElementById('submitCityBtn');
}

/**
 * Настройка обработчиков событий
 */
function setupEventListeners() {
    elements.addCityBtn.addEventListener('click', openAddCityModal);
    elements.closeModalBtn.addEventListener('click', closeAddCityModal);
    elements.cancelCityBtn.addEventListener('click', closeAddCityModal);
    elements.cityForm.addEventListener('submit', handleCityFormSubmit);
    elements.refreshBtn.addEventListener('click', handleRefresh);
    elements.cityInput.addEventListener('input', handleCityInput);
    elements.cityInput.addEventListener('keydown', handleCityInputKeydown);
    elements.addCityModal.addEventListener('click', handleModalOverlayClick);
}

/**
 * Загрузка сохраненного состояния
 */
function loadSavedState() {
    const savedState = loadAppState();
    
    if (savedState) {
        appState = savedState;
        
        // Загружаем погоду для сохраненного местоположения, если есть
        if (appState.currentLocation) {
            // Обновляем заголовок
            if (elements.currentLocationTitle) {
                elements.currentLocationTitle.textContent = appState.currentLocation.name;
            }
            loadWeatherForLocation(appState.currentLocation, 'current');
        }
        
        // Загружаем дополнительные города
        if (appState.additionalCities && appState.additionalCities.length > 0) {
            appState.additionalCities.forEach(city => {
                addCityCard(city);
                loadWeatherForLocation(city, 'additional');
            });
        }
    }
    
    // Всегда запрашиваем геолокацию при загрузке страницы
    // Если есть сохраненное местоположение, оно будет обновлено
    requestGeolocation();
}

/**
 * Запрос геолокации
 */
function requestGeolocation() {
    if (!navigator.geolocation) {
        openAddCityModal();
        return;
    }

    navigator.geolocation.getCurrentPosition(
        async (position) => {
            const latitude = position.coords.latitude;
            const longitude = position.coords.longitude;
            
            // Получаем название города по координатам
            let cityName = null;
            try {
                cityName = await getCityNameByCoordinates(latitude, longitude);
            } catch (error) {
                // Если не удалось получить название города, используем базовое название
            }
            
            const locationName = cityName 
                ? `Текущее местоположение: ${cityName}`
                : 'Текущее местоположение';
            
            const location = {
                type: 'geolocation',
                name: locationName,
                latitude: latitude,
                longitude: longitude
            };
            
            appState.currentLocation = location;
            saveAppState(appState);
            
            // Обновляем заголовок
            if (elements.currentLocationTitle) {
                elements.currentLocationTitle.textContent = locationName;
            }
            
            loadWeatherForLocation(location, 'current');
        },
        (error) => {
            openAddCityModal();
        },
        {
            enableHighAccuracy: true,
            timeout: 10000,
            maximumAge: 0
        }
    );
}

/**
 * Загрузка погоды для локации
 * @param {Object} location - Объект локации
 * @param {string} type - Тип локации ('current' или 'additional')
 */
async function loadWeatherForLocation(location, type) {
    const cardId = type === 'current' ? 'currentLocationCard' : `city-${location.name}`;
    const contentId = type === 'current' ? 'currentLocationContent' : `city-content-${location.name}`;
    
    showLoadingState(cardId, contentId);
    
    try {
        const weatherData = await getWeatherForecast(location.latitude, location.longitude, 3);
        displayWeather(cardId, contentId, location, weatherData);
    } catch (error) {
        showErrorState(cardId, contentId, error.message, () => {
        loadWeatherForLocation(location, type);
    });
    }
}

/**
 * Отображение состояния загрузки
 * @param {string} cardId - ID карточки
 * @param {string} contentId - ID контейнера контента
 */
function showLoadingState(cardId, contentId) {
    const card = document.getElementById(cardId);
    const content = document.getElementById(contentId);
    
    if (!card || !content) return;
    
    const loading = document.createElement('div');
    loading.className = 'loading';
    loading.id = `${contentId}-loading`;
    
    const spinner = document.createElement('div');
    spinner.className = 'loading__spinner';
    
    const text = document.createElement('p');
    text.className = 'loading__text';
    text.textContent = 'Загрузка данных о погоде...';
    
    loading.appendChild(spinner);
    loading.appendChild(text);
    
    content.innerHTML = '';
    content.appendChild(loading);
}

/**
 * Отображение состояния ошибки
 * @param {string} cardId - ID карточки
 * @param {string} contentId - ID контейнера контента
 * @param {string} message - Сообщение об ошибке
 * @param {Function} retryCallback - Функция для повтора
 */
function showErrorState(cardId, contentId, message, retryCallback) {
    const card = document.getElementById(cardId);
    const content = document.getElementById(contentId);
    
    if (!card || !content) return;
    
    const error = document.createElement('div');
    error.className = 'error';
    error.id = `${contentId}-error`;
    
    const icon = document.createElement('div');
    icon.className = 'error__icon';
    icon.textContent = '⚠️';
    
    const errorMessage = document.createElement('div');
    errorMessage.className = 'error__message';
    errorMessage.textContent = message || 'Произошла ошибка при загрузке данных';
    
    const retryBtn = document.createElement('button');
    retryBtn.className = 'btn btn--primary error__retry';
    retryBtn.textContent = 'Повторить';
    retryBtn.addEventListener('click', retryCallback);
    
    error.appendChild(icon);
    error.appendChild(errorMessage);
    error.appendChild(retryBtn);
    
    content.innerHTML = '';
    content.appendChild(error);
}

/**
 * Отображение прогноза погоды
 * @param {string} cardId - ID карточки
 * @param {string} contentId - ID контейнера контента
 * @param {Object} location - Объект локации
 * @param {Object} weatherData - Данные о погоде
 */
function displayWeather(cardId, contentId, location, weatherData) {
    const content = document.getElementById(contentId);
    if (!content) return;
    
    const forecast = document.createElement('div');
    forecast.className = 'forecast';
    
    weatherData.days.forEach((day, index) => {
        const dayCard = createDayCard(day, index === 0, weatherData.units);
        forecast.appendChild(dayCard);
    });
    
    content.innerHTML = '';
    content.appendChild(forecast);
}

/**
 * Создание карточки дня
 * @param {Object} day - Данные дня
 * @param {boolean} isToday - Является ли сегодняшним днем
 * @param {Object} units - Единицы измерения
 * @returns {HTMLElement} Элемент карточки дня
 */
function createDayCard(day, isToday, units) {
    const dayCard = document.createElement('div');
    dayCard.className = 'forecast-day';
    
    const date = document.createElement('div');
    date.className = 'forecast-day__date';
    const dateObj = new Date(day.date);
    const dateStr = isToday 
        ? 'Сегодня' 
        : dateObj.toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' });
    date.textContent = dateStr;
    
    const temp = document.createElement('div');
    temp.className = 'forecast-day__temp';
    if (day.temperature.max !== null && day.temperature.min !== null) {
        temp.textContent = `${Math.round(day.temperature.max)}° / ${Math.round(day.temperature.min)}°`;
    } else if (day.temperature.avg !== null) {
        temp.textContent = `${Math.round(day.temperature.avg)}°`;
    }
    
    const description = document.createElement('div');
    description.className = 'forecast-day__description';
    if (day.precipitation.hasPrecipitation) {
        description.textContent = day.precipitation.snowfall > 0 ? 'Снег' : 'Дождь';
    } else {
        description.textContent = 'Ясно';
    }
    
    const details = document.createElement('div');
    details.className = 'forecast-day__details';
    
    if (day.precipitation.rain > 0) {
        const rainItem = document.createElement('div');
        rainItem.className = 'forecast-day__detail-item';
        
        const rainLabel = document.createElement('span');
        rainLabel.textContent = 'Дождь:';
        const rainValue = document.createElement('span');
        rainValue.textContent = `${day.precipitation.rain} ${units.rain}`;
        
        rainItem.appendChild(rainLabel);
        rainItem.appendChild(rainValue);
        details.appendChild(rainItem);
    }
    
    if (day.precipitation.snowfall > 0) {
        const snowItem = document.createElement('div');
        snowItem.className = 'forecast-day__detail-item';
        
        const snowLabel = document.createElement('span');
        snowLabel.textContent = 'Снег:';
        const snowValue = document.createElement('span');
        snowValue.textContent = `${day.precipitation.snowfall} ${units.snowfall}`;
        
        snowItem.appendChild(snowLabel);
        snowItem.appendChild(snowValue);
        details.appendChild(snowItem);
    }
    
    if (day.snowDepth > 0) {
        const depthItem = document.createElement('div');
        depthItem.className = 'forecast-day__detail-item';
        
        const depthLabel = document.createElement('span');
        depthLabel.textContent = 'Глубина снега:';
        const depthValue = document.createElement('span');
        depthValue.textContent = `${day.snowDepth} ${units.snowDepth}`;
        
        depthItem.appendChild(depthLabel);
        depthItem.appendChild(depthValue);
        details.appendChild(depthItem);
    }
    
    dayCard.appendChild(date);
    dayCard.appendChild(temp);
    dayCard.appendChild(description);
    if (details.children.length > 0) {
        dayCard.appendChild(details);
    }
    
    return dayCard;
}

/**
 * Открытие модального окна добавления города
 */
function openAddCityModal() {
    elements.addCityModal.classList.add('active');
    elements.cityInput.focus();
    elements.cityInput.value = '';
    elements.citySuggestions.innerHTML = '';
    elements.citySuggestions.classList.remove('active');
    elements.cityInputError.textContent = '';
    selectedSuggestionIndex = -1;
}

/**
 * Закрытие модального окна добавления города
 */
function closeAddCityModal() {
    elements.addCityModal.classList.remove('active');
    elements.cityInput.value = '';
    elements.citySuggestions.innerHTML = '';
    elements.citySuggestions.classList.remove('active');
    elements.cityInputError.textContent = '';
    selectedSuggestionIndex = -1;
}

/**
 * Обработка клика по overlay модального окна
 * @param {Event} event - Событие клика
 */
function handleModalOverlayClick(event) {
    if (event.target === elements.addCityModal || event.target.classList.contains('modal__overlay')) {
        closeAddCityModal();
    }
}

/**
 * Обработка ввода в поле города
 * @param {Event} event - Событие ввода
 */
function handleCityInput(event) {
    const query = event.target.value.trim();
    
    clearTimeout(autocompleteTimer);
    
    if (query.length < 2) {
        elements.citySuggestions.innerHTML = '';
        elements.citySuggestions.classList.remove('active');
        elements.cityInputError.textContent = '';
        return;
    }
    
    autocompleteTimer = setTimeout(() => {
        performCitySearch(query);
    }, 300);
}

/**
 * Выполнение поиска городов
 * @param {string} query - Поисковый запрос
 */
async function performCitySearch(query) {
    try {
        const cities = await searchCities(query);
        displayCitySuggestions(cities);
    } catch (error) {
        elements.cityInputError.textContent = 'Ошибка при поиске городов';
    }
}

/**
 * Отображение предложений городов
 * @param {Array} cities - Массив городов
 */
function displayCitySuggestions(cities) {
    elements.citySuggestions.innerHTML = '';
    selectedSuggestionIndex = -1;
    currentCitySuggestions = cities;
    
    if (cities.length === 0) {
        elements.citySuggestions.classList.remove('active');
        return;
    }
    
    cities.forEach((city, index) => {
        const item = document.createElement('div');
        item.className = 'autocomplete-item';
        item.setAttribute('role', 'option');
        item.setAttribute('data-index', index);
        item.setAttribute('data-city', JSON.stringify(city));
        
        const name = document.createElement('div');
        name.className = 'autocomplete-item__name';
        name.textContent = city.name;
        
        const country = document.createElement('div');
        country.className = 'autocomplete-item__country';
        country.textContent = city.country;
        
        item.appendChild(name);
        item.appendChild(country);
        
        item.addEventListener('click', () => selectCity(city));
        item.addEventListener('mouseenter', () => {
            removeSelection();
            item.classList.add('selected');
            selectedSuggestionIndex = index;
        });
        
        elements.citySuggestions.appendChild(item);
    });
    
    elements.citySuggestions.classList.add('active');
    elements.cityInput.setAttribute('aria-expanded', 'true');
}

/**
 * Выбор города из списка
 * @param {Object} city - Объект города
 */
function selectCity(city) {
    elements.cityInput.value = city.displayName;
    elements.cityInput.setAttribute('data-city', JSON.stringify(city));
    elements.citySuggestions.innerHTML = '';
    elements.citySuggestions.classList.remove('active');
    elements.cityInputError.textContent = '';
    elements.cityInput.setAttribute('aria-expanded', 'false');
}

/**
 * Удаление выделения из всех элементов
 */
function removeSelection() {
    const items = elements.citySuggestions.querySelectorAll('.autocomplete-item');
    items.forEach(item => item.classList.remove('selected'));
}

/**
 * Обработка нажатий клавиш в поле ввода
 * @param {Event} event - Событие клавиатуры
 */
function handleCityInputKeydown(event) {
    const items = elements.citySuggestions.querySelectorAll('.autocomplete-item');
    
    if (items.length === 0) return;
    
    if (event.key === 'ArrowDown') {
        event.preventDefault();
        selectedSuggestionIndex = Math.min(selectedSuggestionIndex + 1, items.length - 1);
        updateSelection(items);
    } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        selectedSuggestionIndex = Math.max(selectedSuggestionIndex - 1, -1);
        updateSelection(items);
    } else if (event.key === 'Enter' && selectedSuggestionIndex >= 0) {
        event.preventDefault();
        const selectedItem = items[selectedSuggestionIndex];
        const cityData = JSON.parse(selectedItem.getAttribute('data-city') || '{}');
        if (cityData.name) {
            selectCity(cityData);
        }
    } else if (event.key === 'Escape') {
        elements.citySuggestions.classList.remove('active');
        selectedSuggestionIndex = -1;
    }
}

/**
 * Обновление выделения в списке
 * @param {NodeList} items - Элементы списка
 */
function updateSelection(items) {
    removeSelection();
    if (selectedSuggestionIndex >= 0 && selectedSuggestionIndex < items.length) {
        items[selectedSuggestionIndex].classList.add('selected');
        items[selectedSuggestionIndex].scrollIntoView({ block: 'nearest' });
    }
}

/**
 * Обработка отправки формы добавления города
 * @param {Event} event - Событие отправки формы
 */
async function handleCityFormSubmit(event) {
    event.preventDefault();
    
    const cityDataStr = elements.cityInput.getAttribute('data-city');
    if (!cityDataStr) {
        elements.cityInputError.textContent = 'Пожалуйста, выберите город из списка';
        return;
    }
    
    try {
        const cityData = JSON.parse(cityDataStr);
        
        if (isCityAlreadyAdded(cityData.name)) {
            elements.cityInputError.textContent = 'Этот город уже добавлен';
            return;
        }
        
        const city = {
            name: cityData.name,
            latitude: cityData.latitude,
            longitude: cityData.longitude
        };
        
        if (!appState.additionalCities) {
            appState.additionalCities = [];
        }
        
        appState.additionalCities.push(city);
        saveAppState(appState);
        
        addCityCard(city);
        loadWeatherForLocation(city, 'additional');
        
        closeAddCityModal();
    } catch (error) {
        elements.cityInputError.textContent = 'Ошибка при добавлении города';
    }
}

/**
 * Проверка, добавлен ли город уже
 * @param {string} cityName - Название города
 * @returns {boolean} true, если город уже добавлен
 */
function isCityAlreadyAdded(cityName) {
    if (appState.currentLocation && appState.currentLocation.name === cityName) {
        return true;
    }
    
    if (appState.additionalCities) {
        return appState.additionalCities.some(city => city.name === cityName);
    }
    
    return false;
}

/**
 * Добавление карточки города
 * @param {Object} city - Объект города
 */
function addCityCard(city) {
    const card = document.createElement('div');
    card.className = 'weather-card';
    card.id = `city-${city.name}`;
    
    const header = document.createElement('div');
    header.className = 'weather-card__header';
    
    const title = document.createElement('h2');
    title.className = 'weather-card__title';
    title.textContent = city.name;
    
    const removeBtn = document.createElement('button');
    removeBtn.className = 'weather-card__remove';
    removeBtn.textContent = '×';
    removeBtn.setAttribute('aria-label', `Удалить ${city.name}`);
    removeBtn.addEventListener('click', () => removeCity(city.name));
    
    header.appendChild(title);
    header.appendChild(removeBtn);
    
    const content = document.createElement('div');
    content.className = 'weather-card__content';
    content.id = `city-content-${city.name}`;
    
    card.appendChild(header);
    card.appendChild(content);
    
    elements.citiesList.appendChild(card);
}

/**
 * Удаление города
 * @param {string} cityName - Название города
 */
function removeCity(cityName) {
    appState.additionalCities = appState.additionalCities.filter(
        city => city.name !== cityName
    );
    saveAppState(appState);
    
    const card = document.getElementById(`city-${cityName}`);
    if (card) {
        card.remove();
    }
}

/**
 * Обработка обновления данных
 */
async function handleRefresh() {
    elements.refreshBtn.disabled = true;
    
    const refreshPromises = [];
    
    if (appState.currentLocation) {
        refreshPromises.push(loadWeatherForLocation(appState.currentLocation, 'current'));
    }
    
    if (appState.additionalCities) {
        appState.additionalCities.forEach(city => {
            refreshPromises.push(loadWeatherForLocation(city, 'additional'));
        });
    }
    
    try {
        await Promise.all(refreshPromises);
    } finally {
        elements.refreshBtn.disabled = false;
    }
}

// Инициализация при загрузке страницы
document.addEventListener('DOMContentLoaded', init);

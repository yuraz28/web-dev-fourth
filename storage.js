/**
 * Модуль для работы с localStorage
 */

const STORAGE_KEY = 'weatherAppState';

/**
 * Сохранение состояния приложения в localStorage
 * @param {Object} state - Состояние приложения
 */
export function saveAppState(state) {
    try {
        const stateJson = JSON.stringify(state);
        localStorage.setItem(STORAGE_KEY, stateJson);
    } catch (error) {
        throw new Error(`Ошибка при сохранении состояния: ${error.message}`);
    }
}

/**
 * Загрузка состояния приложения из localStorage
 * @returns {Object|null} Состояние приложения или null, если не найдено
 */
export function loadAppState() {
    try {
        const stateJson = localStorage.getItem(STORAGE_KEY);
        if (!stateJson) {
            return null;
        }

        const state = JSON.parse(stateJson);
        return validateState(state) ? state : null;
    } catch (error) {
        return null;
    }
}

/**
 * Очистка состояния приложения из localStorage
 */
export function clearAppState() {
    try {
        localStorage.removeItem(STORAGE_KEY);
    } catch (error) {
        throw new Error(`Ошибка при очистке состояния: ${error.message}`);
    }
}

/**
 * Валидация состояния приложения
 * @param {Object} state - Состояние для валидации
 * @returns {boolean} true, если состояние валидно
 */
function validateState(state) {
    if (!state || typeof state !== 'object') {
        return false;
    }

    if (state.currentLocation) {
        if (!validateLocation(state.currentLocation)) {
            return false;
        }
    }

    if (state.additionalCities) {
        if (!Array.isArray(state.additionalCities)) {
            return false;
        }

        for (const city of state.additionalCities) {
            if (!validateLocation(city)) {
                return false;
            }
        }
    }

    return true;
}

/**
 * Валидация объекта локации
 * @param {Object} location - Объект локации
 * @returns {boolean} true, если локация валидна
 */
function validateLocation(location) {
    if (!location || typeof location !== 'object') {
        return false;
    }

    if (typeof location.name !== 'string' || location.name.trim().length === 0) {
        return false;
    }

    if (typeof location.latitude !== 'number' || isNaN(location.latitude)) {
        return false;
    }

    if (typeof location.longitude !== 'number' || isNaN(location.longitude)) {
        return false;
    }

    if (location.latitude < -90 || location.latitude > 90) {
        return false;
    }

    if (location.longitude < -180 || location.longitude > 180) {
        return false;
    }

    return true;
}

/**
 * Получение начального состояния приложения
 * @returns {Object} Начальное состояние
 */
export function getInitialState() {
    return {
        currentLocation: null,
        additionalCities: []
    };
}

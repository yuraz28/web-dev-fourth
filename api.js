/**
 * Модуль для работы с API прогноза погоды и геокодирования
 */

const WEATHER_API_BASE = 'https://api.open-meteo.com/v1/forecast';
const GEOCODING_API_BASE = 'https://geocoding-api.open-meteo.com/v1/search';

/**
 * Получение прогноза погоды по координатам
 * @param {number} latitude - Широта
 * @param {number} longitude - Долгота
 * @param {number} forecastDays - Количество дней прогноза (по умолчанию 3)
 * @returns {Promise<Object>} Обработанные данные прогноза погоды
 */
export async function getWeatherForecast(latitude, longitude, forecastDays = 3) {
    try {
        const params = new URLSearchParams({
            latitude: latitude.toString(),
            longitude: longitude.toString(),
            hourly: 'temperature_2m,rain,showers,snowfall,snow_depth',
            timezone: 'Europe/Moscow',
            forecast_days: forecastDays.toString()
        });

        const url = `${WEATHER_API_BASE}?${params.toString()}`;
        const response = await fetch(url);

        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }

        const data = await response.json();
        return processWeatherData(data);
    } catch (error) {
        throw new Error(`Ошибка при получении прогноза погоды: ${error.message}`);
    }
}

/**
 * Получение названия города по координатам (обратное геокодирование)
 * @param {number} latitude - Широта
 * @param {number} longitude - Долгота
 * @returns {Promise<string|null>} Название города или null
 */
export async function getCityNameByCoordinates(latitude, longitude) {
    try {
        const params = new URLSearchParams({
            latitude: latitude.toString(),
            longitude: longitude.toString(),
            count: '1',
            language: 'ru',
            format: 'json'
        });

        const url = `${GEOCODING_API_BASE}?${params.toString()}`;
        const response = await fetch(url);

        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }

        const data = await response.json();
        
        if (!data.results || data.results.length === 0) {
            return null;
        }

        const city = data.results[0];
        return city.name || null;
    } catch (error) {
        return null;
    }
}

/**
 * Поиск городов по запросу
 * @param {string} query - Поисковый запрос
 * @returns {Promise<Array>} Массив найденных городов
 */
export async function searchCities(query) {
    if (!query || query.trim().length < 2) {
        return [];
    }

    try {
        const params = new URLSearchParams({
            name: query.trim(),
            count: '10',
            language: 'ru',
            format: 'json'
        });

        const url = `${GEOCODING_API_BASE}?${params.toString()}`;
        const response = await fetch(url);

        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }

        const data = await response.json();
        
        if (!data.results || data.results.length === 0) {
            return [];
        }

        return data.results.map(city => ({
            name: city.name,
            country: city.country || '',
            latitude: city.latitude,
            longitude: city.longitude,
            displayName: `${city.name}${city.country ? `, ${city.country}` : ''}`
        }));
    } catch (error) {
        throw new Error(`Ошибка при поиске городов: ${error.message}`);
    }
}

/**
 * Обработка данных прогноза погоды из API
 * @param {Object} apiResponse - Ответ от API
 * @returns {Object} Обработанные данные по дням
 */
function processWeatherData(apiResponse) {
    const { hourly, hourly_units } = apiResponse;
    
    if (!hourly || !hourly.time || hourly.time.length === 0) {
        throw new Error('Некорректные данные от API');
    }

    const days = groupByDays(hourly);
    const processedDays = days.map(day => processDayData(day, hourly_units));

    return {
        days: processedDays,
        units: {
            temperature: hourly_units.temperature_2m,
            rain: hourly_units.rain,
            snowfall: hourly_units.snowfall,
            snowDepth: hourly_units.snow_depth
        }
    };
}

/**
 * Группировка данных по дням
 * @param {Object} hourly - Почасовые данные
 * @returns {Array} Массив данных по дням
 */
function groupByDays(hourly) {
    const days = {};
    const times = hourly.time;
    const temperatures = hourly.temperature_2m;
    const rains = hourly.rain;
    const showers = hourly.showers;
    const snowfalls = hourly.snowfall;
    const snowDepths = hourly.snow_depth;

    for (let i = 0; i < times.length; i++) {
        const dateTime = new Date(times[i]);
        const dateKey = dateTime.toISOString().split('T')[0];

        if (!days[dateKey]) {
            days[dateKey] = {
                date: dateKey,
                dateTime: dateTime,
                temperatures: [],
                rains: [],
                showers: [],
                snowfalls: [],
                snowDepths: []
            };
        }

        days[dateKey].temperatures.push(temperatures[i]);
        days[dateKey].rains.push(rains[i]);
        days[dateKey].showers.push(showers[i]);
        days[dateKey].snowfalls.push(snowfalls[i]);
        days[dateKey].snowDepths.push(snowDepths[i]);
    }

    return Object.values(days).sort((a, b) => a.dateTime - b.dateTime);
}

/**
 * Обработка данных одного дня
 * @param {Object} day - Данные дня
 * @param {Object} units - Единицы измерения
 * @returns {Object} Обработанные данные дня
 */
function processDayData(day, units) {
    const temperatures = day.temperatures.filter(t => t !== null && t !== undefined);
    const rains = day.rains.filter(r => r !== null && r !== undefined);
    const snowfalls = day.snowfalls.filter(s => s !== null && s !== undefined);
    const snowDepths = day.snowDepths.filter(sd => sd !== null && sd !== undefined);

    const minTemp = temperatures.length > 0 ? Math.min(...temperatures) : null;
    const maxTemp = temperatures.length > 0 ? Math.max(...temperatures) : null;
    const avgTemp = temperatures.length > 0 
        ? Math.round(temperatures.reduce((a, b) => a + b, 0) / temperatures.length * 10) / 10
        : null;

    const totalRain = rains.length > 0 ? rains.reduce((a, b) => a + b, 0) : 0;
    const totalSnowfall = snowfalls.length > 0 ? snowfalls.reduce((a, b) => a + b, 0) : 0;
    const maxSnowDepth = snowDepths.length > 0 ? Math.max(...snowDepths) : 0;

    const hasPrecipitation = totalRain > 0 || totalSnowfall > 0;

    return {
        date: day.date,
        dateTime: day.dateTime,
        temperature: {
            min: minTemp,
            max: maxTemp,
            avg: avgTemp
        },
        precipitation: {
            rain: Math.round(totalRain * 10) / 10,
            snowfall: Math.round(totalSnowfall * 10) / 10,
            hasPrecipitation: hasPrecipitation
        },
        snowDepth: Math.round(maxSnowDepth * 100) / 100
    };
}

import { useState, useEffect } from 'react';
import './App.css';

// API urls
const GEOCODING_API = 'https://geocoding-api.open-meteo.com/v1/search';
const WEATHER_API = 'https://api.open-meteo.com/v1/forecast';

// Helper to convert WMO weather codes to human-readable text
function getWeatherCondition(code) {
  if (code === 0) return 'Clear Sky';
  if (code >= 1 && code <= 3) return 'Partly Cloudy';
  if (code >= 45 && code <= 48) return 'Fog';
  if (code >= 51 && code <= 67) return 'Rain';
  if (code >= 71 && code <= 77) return 'Snow';
  if (code >= 80 && code <= 82) return 'Rain Showers';
  if (code >= 95 && code <= 99) return 'Thunderstorm';
  return 'Cloudy';
}

function getWeatherIconUrl(condition) {
  if (condition === 'Clear Sky') {
    return 'https://raw.githubusercontent.com/microsoft/fluentui-emoji/main/assets/Sun/3D/sun_3d.png';
  }
  if (condition === 'Partly Cloudy' || condition === 'Cloudy') {
    return 'https://raw.githubusercontent.com/microsoft/fluentui-emoji/main/assets/Sun%20behind%20cloud/3D/sun_behind_cloud_3d.png';
  }
  if (condition === 'Rain' || condition === 'Rain Showers' || condition === 'Drizzle') {
    return 'https://raw.githubusercontent.com/microsoft/fluentui-emoji/main/assets/Cloud%20with%20rain/3D/cloud_with_rain_3d.png';
  }
  if (condition === 'Thunderstorm') {
    return 'https://raw.githubusercontent.com/microsoft/fluentui-emoji/main/assets/Cloud%20with%20lightning/3D/cloud_with_lightning_3d.png';
  }
  if (condition === 'Snow') {
    return 'https://raw.githubusercontent.com/microsoft/fluentui-emoji/main/assets/Snowflake/3D/snowflake_3d.png';
  }
  if (condition === 'Fog') {
    return 'https://raw.githubusercontent.com/microsoft/fluentui-emoji/main/assets/Cloud/3D/cloud_3d.png';
  }
  return 'https://raw.githubusercontent.com/microsoft/fluentui-emoji/main/assets/Sun%20behind%20cloud/3D/sun_behind_cloud_3d.png';
}

export default function App() {
  const [weather, setWeather] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [unit, setUnit] = useState('C'); // 'C' or 'F'
  const [suggestions, setSuggestions] = useState([]);
  const [suggestionsLoading, setSuggestionsLoading] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);

  // Fetch weather data from Open-Meteo
  const fetchWeather = async (city) => {
    setLoading(true);
    setError(null);
    setShowSuggestions(false);
    try {
      // 1. Search city lat/long
      const geoRes = await fetch(`${GEOCODING_API}?name=${encodeURIComponent(city)}&count=1`);
      if (!geoRes.ok) throw new Error('Geocoding service unavailable');
      const geoData = await geoRes.json();

      if (!geoData.results || geoData.results.length === 0) {
        throw new Error(`City "${city}" not found`);
      }

      const { latitude, longitude, name, country } = geoData.results[0];

      // 2. Fetch current weather and hourly precipitation probability
      const weatherRes = await fetch(
        `${WEATHER_API}?latitude=${latitude}&longitude=${longitude}&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,wind_speed_10m,weather_code&hourly=precipitation_probability`
      );
      if (!weatherRes.ok) throw new Error('Weather service unavailable');
      const weatherData = await weatherRes.json();

      // Find precipitation probability from hourly data matching the current time
      let hourlyPrecipProb = 0;
      if (weatherData.current && weatherData.hourly && weatherData.hourly.time) {
        const currentTimeString = weatherData.current.time;
        const timeIndex = weatherData.hourly.time.indexOf(currentTimeString);
        if (timeIndex !== -1 && weatherData.hourly.precipitation_probability) {
          hourlyPrecipProb = weatherData.hourly.precipitation_probability[timeIndex];
        }
      }

      setWeather({
        cityName: name,
        country: country || '',
        temp: weatherData.current.temperature_2m,
        feelsLike: weatherData.current.apparent_temperature,
        humidity: weatherData.current.relative_humidity_2m,
        windSpeed: weatherData.current.wind_speed_10m,
        precipitationProb: hourlyPrecipProb,
        weatherCode: weatherData.current.weather_code
      });
    } catch (err) {
      setError(err.message);
      setWeather(null);
    } finally {
      setLoading(false);
    }
  };

  // Load Kathmandu by default
  useEffect(() => {
    fetchWeather('Kathmandu');
  }, []);

  // Fetch suggestions with simple debounce
  useEffect(() => {
    if (searchQuery.trim().length < 2) {
      setSuggestions([]);
      return;
    }

    const delayDebounce = setTimeout(async () => {
      setSuggestionsLoading(true);
      try {
        const res = await fetch(`${GEOCODING_API}?name=${encodeURIComponent(searchQuery)}&count=5`);
        if (res.ok) {
          const data = await res.json();
          setSuggestions(data.results || []);
        }
      } catch (err) {
        // Ignored
      } finally {
        setSuggestionsLoading(false);
      }
    }, 300);

    return () => clearTimeout(delayDebounce);
  }, [searchQuery]);

  // Click outside to close dropdown suggestions
  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (!e.target.closest('.search-bar-wrapper')) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener('click', handleOutsideClick);
    return () => document.removeEventListener('click', handleOutsideClick);
  }, []);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    if (!searchQuery.trim()) {
      setError('Please enter a city name');
      return;
    }
    fetchWeather(searchQuery.trim());
  };

  // Handle suggestion selection
  const handleSelectSuggestion = (suggestion) => {
    const fullCityName = suggestion.name;
    setSearchQuery(fullCityName);
    setShowSuggestions(false);
    fetchWeather(fullCityName);
  };

  // Convert celsius to fahrenheit if selected
  const getDisplayTemp = (celsius) => {
    if (unit === 'C') return Math.round(celsius);
    return Math.round((celsius * 9) / 5 + 32);
  };

  const getDisplayUnitLabel = () => {
    return unit === 'C' ? '°C' : '°F';
  };

  const conditionText = weather ? getWeatherCondition(weather.weatherCode) : 'Cloudy';

  return (
    <div className="app">
      <div className="app-container">
        {/* Header */}
        <header className="app-header">
          <h1 className="app-title">मौसम जानकारी</h1>
          <p className="app-subtitle">Accurate weather information</p>
        </header>

        {/* Search Input Bar with autocomplete suggestions */}
        <div className="search-bar-wrapper">
          <form className="search-bar" onSubmit={handleSearchSubmit}>
            <div className="search-input-wrapper">
              <svg
                className="search-icon"
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <circle cx="11" cy="11" r="8" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
              <input
                type="text"
                className="search-input"
                placeholder="Search for a city..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setShowSuggestions(true);
                }}
                onFocus={() => setShowSuggestions(true)}
                disabled={loading}
              />
            </div>
            <button type="submit" className="search-button" disabled={loading}>
              Search
            </button>
          </form>

          {showSuggestions && searchQuery.trim().length >= 2 && (
            <ul className="suggestions-dropdown">
              {suggestionsLoading && (
                <li className="suggestions-status">Searching for cities...</li>
              )}
              {!suggestionsLoading && suggestions.length === 0 && (
                <li className="suggestions-status">No cities found</li>
              )}
              {!suggestionsLoading && suggestions.map((item) => (
                <li 
                  key={item.id} 
                  className="suggestion-item"
                  onClick={() => handleSelectSuggestion(item)}
                >
                  <svg className="suggestion-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                    <circle cx="12" cy="10" r="3" />
                  </svg>
                  <div className="suggestion-details">
                    <span className="suggestion-name">{item.name}</span>
                    <span className="suggestion-region">
                      {item.admin1 ? `${item.admin1}, ` : ''}{item.country}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Content Area */}
        <main className="app-content">
          {loading && (
            <div className="loading-container">
              <div className="spinner-ring">
                <div className="spinner-ring-inner" />
              </div>
              <p className="loading-text">Loading weather...</p>
              <div className="loading-dots">
                <span className="dot" />
                <span className="dot" />
                <span className="dot" />
              </div>
            </div>
          )}

          {error && !loading && (
            <div className="error-container">
              <div className="error-icon-wrapper">
                <svg
                  className="error-icon"
                  width="32"
                  height="32"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <circle cx="12" cy="12" r="10" />
                  <line x1="12" y1="8" x2="12" y2="12" />
                  <line x1="12" y1="16" x2="12.01" y2="16" />
                </svg>
              </div>
              <p className="error-text">{error}</p>
              <p className="error-hint">Please check the spelling and try again.</p>
            </div>
          )}

          {weather && !loading && !error && (
            <div className="weather-card-wrapper">
              <div className="main-weather-card">
                {/* Background skyline/clouds */}
                <div className="card-bg-decoration">
                  <svg className="bg-cloud-svg" width="160" height="60" viewBox="0 0 160 60" fill="none">
                    <ellipse cx="120" cy="20" rx="35" ry="16" fill="#dce4f0" opacity="0.5" />
                    <ellipse cx="90" cy="15" rx="25" ry="12" fill="#e2eaf4" opacity="0.4" />
                    <ellipse cx="140" cy="35" rx="20" ry="10" fill="#dce4f0" opacity="0.35" />
                  </svg>
                  {(conditionText.includes('Rain') || conditionText.includes('Thunderstorm') || conditionText.includes('Drizzle')) && (
                    <svg className="bg-rain-svg" width="120" height="100" viewBox="0 0 120 100" fill="none">
                      <line x1="20" y1="0" x2="12" y2="30" stroke="#c7d4e3" strokeWidth="1.5" strokeLinecap="round" opacity="0.5" />
                      <line x1="40" y1="5" x2="32" y2="35" stroke="#c7d4e3" strokeWidth="1.5" strokeLinecap="round" opacity="0.4" />
                      <line x1="60" y1="0" x2="52" y2="30" stroke="#c7d4e3" strokeWidth="1.5" strokeLinecap="round" opacity="0.55" />
                      <line x1="80" y1="8" x2="72" y2="38" stroke="#c7d4e3" strokeWidth="1.5" strokeLinecap="round" opacity="0.35" />
                      <line x1="100" y1="3" x2="92" y2="33" stroke="#c7d4e3" strokeWidth="1.5" strokeLinecap="round" opacity="0.45" />
                    </svg>
                  )}
                  <svg className="bg-city-svg" viewBox="0 0 200 100" fill="none" preserveAspectRatio="xMaxYMax meet">
                    <rect x="10" y="50" width="12" height="50" fill="#c9d5e5" opacity="0.5" rx="1" />
                    <rect x="26" y="30" width="10" height="70" fill="#c9d5e5" opacity="0.45" rx="1" />
                    <rect x="40" y="45" width="14" height="55" fill="#c9d5e5" opacity="0.5" rx="1" />
                    <rect x="58" y="25" width="10" height="75" fill="#c9d5e5" opacity="0.4" rx="1" />
                    <rect x="72" y="55" width="12" height="45" fill="#c9d5e5" opacity="0.5" rx="1" />
                    <rect x="88" y="35" width="14" height="65" fill="#c9d5e5" opacity="0.45" rx="1" />
                    <rect x="108" y="15" width="4" height="85" fill="#c9d5e5" opacity="0.5" rx="1" />
                    <rect x="104" y="40" width="12" height="60" fill="#c9d5e5" opacity="0.45" rx="1" />
                    <line x1="110" y1="5" x2="110" y2="15" stroke="#c9d5e5" strokeWidth="2" opacity="0.5" />
                    <polygon points="140,60 125,70 155,70" fill="#c9d5e5" opacity="0.5" />
                    <polygon points="140,50 128,58 152,58" fill="#c9d5e5" opacity="0.45" />
                    <polygon points="140,42 132,48 148,48" fill="#c9d5e5" opacity="0.4" />
                    <rect x="137" y="70" width="6" height="30" fill="#c9d5e5" opacity="0.5" rx="1" />
                    <rect x="160" y="40" width="14" height="60" fill="#c9d5e5" opacity="0.5" rx="1" />
                    <rect x="178" y="55" width="10" height="45" fill="#c9d5e5" opacity="0.45" rx="1" />
                    <rect x="192" y="35" width="8" height="65" fill="#c9d5e5" opacity="0.4" rx="1" />
                  </svg>
                </div>

                <div className="main-card-content">
                  {/* Weather Illustration & Temp */}
                  <div className="temp-row">
                    <div className="weather-icon-area">
                      <img 
                        src={getWeatherIconUrl(conditionText)} 
                        alt={conditionText} 
                        style={{ width: '120px', height: '120px', objectFit: 'contain' }} 
                      />
                    </div>

                    <div className="temp-area">
                      <div className="temp-display">
                        <span className="temp-value">{getDisplayTemp(weather.temp)}</span>
                        <span className="temp-unit-inline">{getDisplayUnitLabel()}</span>
                      </div>
                      <div className="unit-toggle">
                        <button
                          type="button"
                          className={`unit-btn ${unit === 'C' ? 'active' : ''}`}
                          onClick={() => setUnit('C')}
                        >
                          °C
                        </button>
                        <button
                          type="button"
                          className={`unit-btn ${unit === 'F' ? 'active' : ''}`}
                          onClick={() => setUnit('F')}
                        >
                          °F
                        </button>
                      </div>
                    </div>
                  </div>

                  <h2 className="weather-condition-text">{conditionText}</h2>
                  <p className="feels-like-text">Feels like: {getDisplayTemp(weather.feelsLike)}{getDisplayUnitLabel()}</p>

                  <div className="location-row">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                      <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z" fill="#3B82F6" />
                      <circle cx="12" cy="9" r="2.5" fill="#ffffff" />
                    </svg>
                    <span className="location-text">
                      {weather.cityName}{weather.country ? `, ${weather.country}` : ''}
                    </span>
                  </div>
                </div>
              </div>

              {/* 4 Bottom Cards */}
              <div className="info-cards-grid">
                {/* Precipitation */}
                <div className="info-card">
                  <div className="info-card-icon">
                    <svg width="32" height="32" viewBox="0 0 32 32" fill="none">
                      <ellipse cx="14" cy="10" rx="6" ry="4.5" fill="#93C5FD" />
                      <ellipse cx="20" cy="9" rx="6" ry="5" fill="#60A5FA" />
                      <ellipse cx="17" cy="7" rx="5" ry="4" fill="#BFDBFE" />
                      <rect x="9" y="10" width="16" height="5" rx="2.5" fill="#60A5FA" />
                      <ellipse cx="11" cy="20" rx="1.2" ry="2" fill="#3B82F6" />
                      <ellipse cx="16" cy="21" rx="1.2" ry="2" fill="#3B82F6" />
                      <ellipse cx="21" cy="20" rx="1.2" ry="2" fill="#3B82F6" />
                    </svg>
                  </div>
                  <span className="info-card-label">Precipitation</span>
                  <span className="info-card-value">{weather.precipitationProb}%</span>
                  <div className="info-card-accent" />
                </div>

                {/* Humidity */}
                <div className="info-card">
                  <div className="info-card-icon">
                    <svg width="32" height="32" viewBox="0 0 32 32" fill="none">
                      <path d="M16 4s-8 8.5-8 14a8 8 0 1 0 16 0c0-5.5-8-14-8-14z" fill="#3B82F6" />
                    </svg>
                  </div>
                  <span className="info-card-label">Humidity</span>
                  <span className="info-card-value">{weather.humidity}%</span>
                  <div className="info-card-accent" />
                </div>

                {/* Wind Speed */}
                <div className="info-card">
                  <div className="info-card-icon">
                    <svg width="32" height="32" viewBox="0 0 32 32" fill="none">
                      <path d="M6 12h14a3 3 0 1 0-3-3" stroke="#3B82F6" strokeWidth="2.5" strokeLinecap="round" fill="none" />
                      <path d="M4 18h18a3 3 0 1 1-3 3" stroke="#60A5FA" strokeWidth="2.5" strokeLinecap="round" fill="none" />
                    </svg>
                  </div>
                  <span className="info-card-label">Wind</span>
                  <span className="info-card-value">{Math.round(weather.windSpeed)} km/h</span>
                  <div className="info-card-accent" />
                </div>

                {/* Feels Like Temperature */}
                <div className="info-card">
                  <div className="info-card-icon">
                    <svg width="32" height="32" viewBox="0 0 32 32" fill="none">
                      <rect x="12" y="4" width="8" height="18" rx="4" stroke="#3B82F6" strokeWidth="2" fill="none" />
                      <circle cx="16" cy="24" r="5" fill="#3B82F6" />
                    </svg>
                  </div>
                  <span className="info-card-label">Temperature</span>
                  <span className="info-card-value">{getDisplayTemp(weather.temp)}{getDisplayUnitLabel()}</span>
                  <div className="info-card-accent" />
                </div>
              </div>
            </div>
          )}
        </main>

        {/* Footer */}
        <footer className="app-footer">
          {weather && !loading && !error && (
            <div className="last-updated" style={{ marginBottom: '12px' }}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="23 4 23 10 17 10" />
                <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" />
              </svg>
              <span>Last updated: A few moments ago</span>
            </div>
          )}
          <p className="developed-by">Developed by Saurav - Weather App</p>
        </footer>
      </div>
    </div>
  );
}

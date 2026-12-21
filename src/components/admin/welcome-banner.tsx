"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import {
  CalendarDays,
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudMoon,
  CloudOff,
  CloudRain,
  CloudSun,
  Moon,
  Sun,
  type LucideIcon,
} from "lucide-react";

interface Coordinates {
  latitude: number;
  longitude: number;
}

// Semarang dipakai sebagai lokasi fallback saat izin geolokasi ditolak/tidak tersedia.
const FALLBACK_COORDS: Coordinates = { latitude: -6.9667, longitude: 110.4167 };
const FALLBACK_LABEL = "Semarang";
const GPS_LABEL = "Lokasi Anda";

const GEOLOCATION_TIMEOUT_MS = 6000;
const FETCH_TIMEOUT_MS = 8000;
const WEATHER_CACHE_PREFIX = "osn-lms-admin-weather";
const WEATHER_CACHE_TTL_MS = 20 * 60 * 1000;

type WeatherLocation = "gps" | "fallback";

interface WeatherSnapshot {
  temperature: number;
  weatherCode: number;
  isDay: number;
  location: WeatherLocation;
}

type WeatherState =
  | { status: "loading" }
  | ({ status: "ready" } & WeatherSnapshot)
  | { status: "unavailable" };

interface CachedWeather {
  temperature: number;
  weatherCode: number;
  isDay: number;
  fetchedAt: number;
}

interface OpenMeteoResponse {
  current?: {
    temperature_2m?: number;
    weather_code?: number;
    is_day?: number;
  };
}

function coarseKey(latitude: number, longitude: number): string {
  // Koordinat dibulatkan 1 desimal (~11 km) agar cache tetap efektif di sekitar lokasi.
  return `${latitude.toFixed(1)},${longitude.toFixed(1)}`;
}

function weatherCacheKey(latitude: number, longitude: number): string {
  return `${WEATHER_CACHE_PREFIX}:${coarseKey(latitude, longitude)}`;
}

function readWeatherCache(latitude: number, longitude: number): CachedWeather | null {
  try {
    const raw = window.sessionStorage.getItem(weatherCacheKey(latitude, longitude));
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as Partial<CachedWeather>;
    if (
      typeof parsed.temperature !== "number" ||
      !Number.isFinite(parsed.temperature) ||
      typeof parsed.weatherCode !== "number" ||
      !Number.isFinite(parsed.weatherCode) ||
      typeof parsed.fetchedAt !== "number" ||
      Date.now() - parsed.fetchedAt > WEATHER_CACHE_TTL_MS
    ) {
      return null;
    }
    return {
      temperature: parsed.temperature,
      weatherCode: parsed.weatherCode,
      isDay: typeof parsed.isDay === "number" ? parsed.isDay : 1,
      fetchedAt: parsed.fetchedAt,
    };
  } catch {
    return null;
  }
}

function writeWeatherCache(
  latitude: number,
  longitude: number,
  data: Omit<CachedWeather, "fetchedAt">,
): void {
  try {
    window.sessionStorage.setItem(
      weatherCacheKey(latitude, longitude),
      JSON.stringify({ ...data, fetchedAt: Date.now() }),
    );
  } catch {
    // sessionStorage tidak tersedia / penuh: abaikan cache, data tetap ditampilkan.
  }
}

function describeWeather(code: number, isDay: number): { label: string; icon: LucideIcon } {
  const daytime = isDay !== 0;
  if (code === 0) {
    return { label: "Cerah", icon: daytime ? Sun : Moon };
  }
  if (code === 1 || code === 2) {
    return { label: "Cerah Berawan", icon: daytime ? CloudSun : CloudMoon };
  }
  if (code === 3) {
    return { label: "Berawan", icon: Cloud };
  }
  if (code === 45 || code === 48) {
    return { label: "Kabut", icon: CloudFog };
  }
  if (code >= 51 && code <= 57) {
    return { label: "Gerimis", icon: CloudDrizzle };
  }
  if (code === 61 || code === 80) {
    return { label: "Hujan Ringan", icon: CloudRain };
  }
  if (code === 63 || code === 66 || code === 81) {
    return { label: "Hujan", icon: CloudRain };
  }
  if (code === 65 || code === 67 || code === 82) {
    return { label: "Hujan Lebat", icon: CloudRain };
  }
  if (code >= 95) {
    return { label: "Badai Petir", icon: CloudLightning };
  }
  return { label: "Berawan", icon: Cloud };
}

function subscribeMounted(): () => void {
  // Tidak ada event yang perlu didengarkan: cukup penanda bahwa komponen sudah
  // ter-mount di klien sehingga tanggal lokal aman dirender tanpa hydration mismatch.
  return () => undefined;
}

export default function WelcomeBanner() {
  const mounted = useSyncExternalStore(
    subscribeMounted,
    () => true,
    () => false,
  );
  const today = mounted ? new Date() : null;
  const [weather, setWeather] = useState<WeatherState>({ status: "loading" });

  useEffect(() => {
    let cancelled = false;
    const abortController = new AbortController();
    let geoTimeoutId: number | undefined;
    let fetchTimeoutId: number | undefined;

    async function fetchWeather(latitude: number, longitude: number, location: WeatherLocation) {
      try {
        fetchTimeoutId = window.setTimeout(() => abortController.abort(), FETCH_TIMEOUT_MS);
        const url =
          `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}` +
          `&current=temperature_2m,weather_code,is_day&timezone=auto`;
        const response = await fetch(url, { signal: abortController.signal });
        if (!response.ok) {
          throw new Error("Weather request failed");
        }
        const data = (await response.json()) as OpenMeteoResponse;
        const current = data.current;
        if (
          typeof current?.temperature_2m !== "number" ||
          !Number.isFinite(current.temperature_2m) ||
          typeof current.weather_code !== "number" ||
          !Number.isFinite(current.weather_code)
        ) {
          throw new Error("Invalid weather payload");
        }
        const isDay = typeof current.is_day === "number" ? current.is_day : 1;
        writeWeatherCache(latitude, longitude, {
          temperature: current.temperature_2m,
          weatherCode: current.weather_code,
          isDay,
        });
        if (!cancelled) {
          setWeather({
            status: "ready",
            temperature: Math.round(current.temperature_2m),
            weatherCode: current.weather_code,
            isDay,
            location,
          });
        }
      } catch {
        if (!cancelled) {
          setWeather({ status: "unavailable" });
        }
      } finally {
        if (fetchTimeoutId !== undefined) {
          window.clearTimeout(fetchTimeoutId);
          fetchTimeoutId = undefined;
        }
      }
    }

    function loadFor(latitude: number, longitude: number, location: WeatherLocation) {
      const cached = readWeatherCache(latitude, longitude);
      if (cached) {
        if (!cancelled) {
          setWeather({
            status: "ready",
            temperature: Math.round(cached.temperature),
            weatherCode: cached.weatherCode,
            isDay: cached.isDay,
            location,
          });
        }
        return;
      }
      void fetchWeather(latitude, longitude, location);
    }

    function loadFallback() {
      loadFor(FALLBACK_COORDS.latitude, FALLBACK_COORDS.longitude, "fallback");
    }

    function requestLocation() {
      if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
        loadFallback();
        return;
      }

      let settled = false;
      const settleFallback = () => {
        if (settled) {
          return;
        }
        settled = true;
        loadFallback();
      };

      geoTimeoutId = window.setTimeout(settleFallback, GEOLOCATION_TIMEOUT_MS);

      try {
        navigator.geolocation.getCurrentPosition(
          (position) => {
            if (settled) {
              return;
            }
            settled = true;
            if (geoTimeoutId !== undefined) {
              window.clearTimeout(geoTimeoutId);
              geoTimeoutId = undefined;
            }
            loadFor(position.coords.latitude, position.coords.longitude, "gps");
          },
          () => {
            if (geoTimeoutId !== undefined) {
              window.clearTimeout(geoTimeoutId);
              geoTimeoutId = undefined;
            }
            settleFallback();
          },
          {
            enableHighAccuracy: false,
            timeout: GEOLOCATION_TIMEOUT_MS,
            maximumAge: 10 * 60 * 1000,
          },
        );
      } catch {
        if (geoTimeoutId !== undefined) {
          window.clearTimeout(geoTimeoutId);
          geoTimeoutId = undefined;
        }
        settleFallback();
      }
    }

    requestLocation();

    return () => {
      cancelled = true;
      if (geoTimeoutId !== undefined) {
        window.clearTimeout(geoTimeoutId);
      }
      if (fetchTimeoutId !== undefined) {
        window.clearTimeout(fetchTimeoutId);
      }
      abortController.abort();
    };
  }, []);

  const dateLabel = today
    ? new Intl.DateTimeFormat("id-ID", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
      }).format(today)
    : null;

  let weatherContent;
  if (weather.status === "ready") {
    const meta = describeWeather(weather.weatherCode, weather.isDay);
    const Icon = meta.icon;
    const locationLabel = weather.location === "gps" ? GPS_LABEL : FALLBACK_LABEL;
    const locationTitle =
      weather.location === "gps"
        ? "Cuaca berdasarkan lokasi perangkat Anda"
        : "Cuaca untuk Semarang (lokasi default)";
    weatherContent = (
      <div className="flex items-center gap-2.5">
        <span
          title={meta.label}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[color:var(--admin-accent-bg)] text-[color:var(--admin-accent-text)]"
        >
          <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
        </span>
        <div className="min-w-0 leading-tight">
          <p className="admin-heading truncate text-sm font-semibold">
            {weather.temperature}°C{" "}
            <span className="admin-text-muted font-medium">· {meta.label}</span>
          </p>
          <p
            className="admin-text-muted truncate text-[11px]"
            title={locationTitle}
          >
            {locationLabel}
          </p>
        </div>
      </div>
    );
  } else if (weather.status === "unavailable") {
    weatherContent = (
      <div className="flex items-center gap-2.5">
        <span className="admin-text-muted flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[color:var(--admin-tint-bg)]">
          <CloudOff className="h-[18px] w-[18px]" aria-hidden="true" />
        </span>
        <p className="admin-text-muted text-sm font-medium">Cuaca tidak tersedia</p>
      </div>
    );
  } else {
    weatherContent = (
      <div className="flex items-center gap-2.5" role="status" aria-label="Memuat cuaca hari ini">
        <span className="admin-skeleton h-9 w-9 shrink-0 rounded-xl" aria-hidden="true" />
        <div className="flex flex-col gap-1.5" aria-hidden="true">
          <span className="admin-skeleton block h-3.5 w-28" />
          <span className="admin-skeleton block h-2.5 w-16" />
        </div>
      </div>
    );
  }

  return (
    <section
      aria-labelledby="admin-welcome-heading"
      className="admin-card grid gap-4 rounded-2xl p-5 sm:p-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] lg:items-center"
    >
      <div className="min-w-0">
        <p className="admin-text-accent text-[11px] font-bold uppercase tracking-[0.18em]">
          MANAJEMEN MATERI
        </p>
        <h1
          id="admin-welcome-heading"
          className="admin-heading mt-1 text-2xl font-bold tracking-tight sm:text-3xl"
        >
          Selamat Datang
        </h1>
      </div>

      <div className="admin-surface-soft rounded-2xl p-4">
        <div className="flex flex-col gap-3">
          {weatherContent}
          <div className="h-px bg-[color:var(--admin-divider)]" aria-hidden="true" />
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[color:var(--admin-tint-bg)] text-[color:var(--admin-text-secondary)]">
              <CalendarDays className="h-[18px] w-[18px]" aria-hidden="true" />
            </span>
            {dateLabel ? (
              <p className="admin-text-soft text-sm font-medium">{dateLabel}</p>
            ) : (
              <span
                className="admin-skeleton block h-4 w-44"
                role="status"
                aria-label="Memuat tanggal hari ini"
              />
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

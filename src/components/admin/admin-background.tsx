"use client";

import { usePathname } from "next/navigation";

// Satu aset lokal dipakai dua layer (siang & malam) agar browser hanya
// mengunduh satu file. Pergantian tema hanya mentransisikan opacity layer.
const MOUNTAIN_BG_SRC = "/images/mountain-bg.webp";

export default function AdminBackground() {
  const pathname = usePathname();
  const editRoute =
    pathname !== null &&
    pathname.startsWith("/admin/lessons/") &&
    pathname.endsWith("/edit");

  return (
    <div
      className="admin-bg pointer-events-none fixed inset-0 -z-10 overflow-hidden"
      aria-hidden="true"
    >
      <div className="admin-bg-layer admin-bg-day absolute inset-0 transition-opacity duration-500 ease-out motion-reduce:transition-none">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={MOUNTAIN_BG_SRC}
          alt=""
          aria-hidden="true"
          decoding="async"
          draggable={false}
          className="admin-bg-img admin-bg-img-day"
        />
        <div className="admin-bg-scrim admin-bg-scrim-day absolute inset-0" />
      </div>

      <div className="admin-bg-layer admin-bg-night absolute inset-0 transition-opacity duration-500 ease-out motion-reduce:transition-none">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={MOUNTAIN_BG_SRC}
          alt=""
          aria-hidden="true"
          decoding="async"
          draggable={false}
          className="admin-bg-img admin-bg-img-night"
        />
        <div className="admin-bg-scrim admin-bg-scrim-night absolute inset-0" />
      </div>

      {/* Scrim tambahan khusus route editor agar teks, rumus, dan tabel lebih nyaman dibaca */}
      <div
        className={`admin-bg-edit-scrim absolute inset-0 transition-opacity duration-300 ease-out motion-reduce:transition-none ${
          editRoute ? "is-active" : ""
        }`}
      />
    </div>
  );
}

"use client";
import { useEffect } from "react";
import { BASE_PATH } from "@/lib/basePath";

export default function RegisterSW() {
  useEffect(() => {
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register(`${BASE_PATH}/sw.js`, { scope: `${BASE_PATH}/` }).catch((e) => console.error("SW登録失敗", e));
    }
  }, []);
  return null;
}

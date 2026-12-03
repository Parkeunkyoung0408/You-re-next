"use client";

import { useEffect, useRef, useState } from "react";

export const CHARACTER_VOICES: Record<string, string> = {
  seojun_01: "/voices/seojun-teaser.mp3",
  siwoo_02: "/voices/siwoo-teaser.mp3",
  taeo_03: "/voices/taeo-teaser.mp3",
};

export const SIGNED_IN_CHARACTER_VOICES: Record<string, string> = {
  seojun_01: "/voices/seojun-welcome.mp3",
  siwoo_02: "/voices/siwoo-welcome.mp3",
  taeo_03: "/voices/taeo-welcome.mp3",
};

/** A single player prevents overlapping previews; no microphone or external service. */
export function useCharacterVoice(signedIn = false) {
  const voices = signedIn ? SIGNED_IN_CHARACTER_VOICES : CHARACTER_VOICES;
  const player = useRef<HTMLAudioElement | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const currentId = useRef<string | null>(null);
  const lastId = useRef("seojun_01");
  const generation = useRef(0);
  const enabledRef = useRef(true);
  const [enabled, setEnabled] = useState(true);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [needsClick, setNeedsClick] = useState(false);
  const [error, setError] = useState("");

  function stop(id?: string) {
    if (id && currentId.current !== id && lastId.current !== id) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    generation.current += 1;
    player.current?.pause();
    if (player.current) player.current.currentTime = 0;
    currentId.current = null;
    setPlayingId(null);
  }

  function play(id: string) {
    if (!enabledRef.current || !voices[id]) return;
    lastId.current = id;
    if (currentId.current === id && player.current && !player.current.paused) return;
    stop();
    const request = generation.current;
    const audio = player.current ?? new Audio();
    player.current = audio;
    currentId.current = id;
    audio.preload = "none";
    audio.src = voices[id];
    audio.volume = 0.8;
    audio.onended = () => { currentId.current = null; setPlayingId(null); };
    setError("");
    void audio.play().then(() => {
      if (request !== generation.current) return;
      setPlayingId(id);
      setNeedsClick(false);
    }).catch((err: unknown) => {
      if (request !== generation.current) return;
      currentId.current = null;
      setPlayingId(null);
      if (err instanceof DOMException && err.name === "NotAllowedError") setNeedsClick(true);
      else if (!(err instanceof DOMException && err.name === "AbortError")) setError("음성을 불러오지 못했어요. 카드를 다시 눌러 주세요.");
    });
  }

  function hover(id: string, pointerType: string) {
    if (pointerType === "touch" || !enabledRef.current) return;
    stop();
    lastId.current = id;
    timer.current = setTimeout(() => play(id), 180);
  }

  function toggle() {
    if (!enabledRef.current || needsClick) {
      enabledRef.current = true;
      setEnabled(true);
      play(lastId.current);
    } else {
      enabledRef.current = false;
      setEnabled(false);
      stop();
    }
  }

  // Authentication changes invalidate both the active clip and queued hover playback.
  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    generation.current += 1;
    player.current?.pause();
    currentId.current = null;
    setPlayingId(null);
    setError("");
  }, [signedIn]);

  useEffect(() => {
    const pause = () => {
      if (timer.current) clearTimeout(timer.current);
      generation.current += 1;
      player.current?.pause();
      currentId.current = null;
      setPlayingId(null);
    };
    const onVisibility = () => { if (document.hidden) pause(); };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("blur", pause);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("blur", pause);
      if (timer.current) clearTimeout(timer.current);
      generation.current += 1;
      player.current?.pause();
      if (player.current) { player.current.onended = null; player.current.removeAttribute("src"); player.current.load(); }
    };
  }, []);

  return { enabled, playingId, needsClick, error, play, hover, stop, toggle };
}

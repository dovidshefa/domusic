import { signMediaUrls } from "@/lib/media-urls.functions";
import logoAsset from "@/assets/lchaim-logo-refined.png.asset.json";
import { trackArtwork } from "@/lib/artwork";
import { detectMediaKind } from "@/lib/media-kind";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import {
  Heart, ListMusic, Flame, Upload, Search, SkipBack, Play, Pause, SkipForward,
  Shuffle, Repeat, Volume2, VolumeX, Music2, Clock, Disc3, X, LayoutGrid,
  Trash2, Plus, ListPlus, LogOut, Maximize2, Minimize2, Download, Sliders,
  Rewind, FastForward, Pencil, User as UserIcon, MoreVertical,
  CheckSquare, Square, CheckCheck, Video, Globe2, Lock, Sparkles, Eye, PanelLeftClose, PanelLeftOpen,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { UploadPanel } from "@/components/UploadPanel";
import { DuplicatesDialog } from "@/components/DuplicatesDialog";
import { MoodPlaylistDialog } from "@/components/MoodPlaylistDialog";
import { findDuplicateGroups, findRenamedMatch } from "@/lib/duplicates";
import { useUploadManager } from "@/lib/upload-manager";
import { PublicLibrary, type PublicTrack } from "@/components/PublicLibrary";
import { toast } from "sonner";
import { Shield } from "lucide-react";
import { AdminMembersDialog } from "@/components/AdminMembersDialog";
import { Infinity as InfinityIcon } from "lucide-react";
import { pickRadioTrack } from "@/lib/radio";
import { LyricsPanel } from "@/components/LyricsPanel";
import { LiveLyricLine } from "@/components/LiveLyricLine";
import { Mic2, List as ListIcon } from "lucide-react";
import { ArrowUpDown, ArrowUp as SortUpIcon, ArrowDown as SortDownIcon, Check as CheckIcon, Type as TypeIcon, CalendarClock, Flame as FlameIcon, Timer as TimerIcon, Heart as HeartIcon, Shuffle as DefaultSortIcon, X as XIcon } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

const SORT_OPTIONS = [
  { key: "default", label: "Default order", icon: DefaultSortIcon, asc: "View order", desc: "View order" },
  { key: "title", label: "Title", icon: TypeIcon, asc: "A → Z", desc: "Z → A" },
  { key: "artist", label: "Artist", icon: UserIcon, asc: "A → Z", desc: "Z → A" },
  { key: "added", label: "Recently added", icon: CalendarClock, asc: "Newest first", desc: "Oldest first" },
  { key: "plays", label: "Most played", icon: FlameIcon, asc: "Most first", desc: "Least first" },
  { key: "duration", label: "Duration", icon: TimerIcon, asc: "Longest first", desc: "Shortest first" },
  { key: "liked", label: "Favorites first", icon: HeartIcon, asc: "Favorites on top", desc: "Favorites last" },
] as const;
const lchaimLogo = logoAsset.url;

export const Route = createFileRoute("/_authenticated/")({
  head: () => ({
    meta: [
      { title: "L'CHAIM BEATS — Your Library" },
      { name: "description", content: "Your personal music & music-video library, synced across devices." },
      { property: "og:title", content: "L'CHAIM BEATS — Your Library" },
      { property: "og:description", content: "Your personal Jewish music and music-video library, synced across devices." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

type Track = {
  id: string;
  song: string;
  artist: string;
  album: string;
  cover: string;
  src: string;
  storage_path: string | null;
  kind: "audio" | "video";
  liked: boolean;
  duration: number | null;
  plays: number;
  is_public: boolean;
  genre: string | null;
  source_track_id: string | null;
};

type Playlist = { id: string; name: string; trackIds: string[]; coverPath?: string | null; cover?: string | null };
type View =
  | { type: "library" | "favorites" | "recent" | "trending" | "artists" | "public-videos" | "public-songs" }
  | { type: "playlist"; id: string }
  | { type: "artist"; name: string };
type EditingTrack = { id: string; song: string; artist: string; album: string } | null;

const RECENT_KEY = "dovid-recent-v1";
const EQ_KEY = "dovid-eq-v1";
const SELECTION_KEY = "dovid-selection-v1";
const UPLOAD_META_KEY = "dovid-upload-meta-v1";
const SIGNED_URL_TTL = 60 * 60 * 24 * 7; // 7 days

const fmt = (s: number) => {
  if (!isFinite(s)) return "0:00";
  const m = Math.floor(s / 60);
  const r = Math.floor(s % 60);
  return `${m}:${r.toString().padStart(2, "0")}`;
};

const ROOMS = {
  none: { label: "Off", decay: 0, tail: 0 },
  studio: { label: "Studio", decay: 0.4, tail: 6 },
  hall: { label: "Concert Hall", decay: 1.8, tail: 3 },
  cathedral: { label: "Cathedral", decay: 3.5, tail: 2 },
  tunnel: { label: "Cyber Tunnel", decay: 2.4, tail: 1.5 },
} as const;
type RoomName = keyof typeof ROOMS;

const DJ_KEY = "dovid-dj-v1";
const SAMPLER_PADS = [
  ["horn", "1", "📢", "Air Horn"], ["siren", "2", "🚨", "Siren"], ["rewind", "3", "⏪", "Rewind"], ["laser", "4", "⚡", "Laser"],
  ["sub", "q", "💥", "808 Drop"], ["boom", "w", "🧨", "Impact"], ["riser", "e", "🚀", "Riser"], ["downer", "r", "🌊", "Dive"],
  ["brake", "a", "🛑", "Brake"], ["scratch", "s", "💽", "Scratch"], ["cut", "d", "✂️", "Drop Cut"], ["glitch", "f", "🔁", "Stutter"],
  ["cheer", "z", "🙌", "Crowd"], ["rim", "x", "🥁", "Rimshot"],
] as const;
const DJ_PRESETS = {
  slowed: { label: "Slowed + Reverb", speed: 0.85, filter: -0.15, reverb: 0.45 },
  nightcore: { label: "Nightcore", speed: 1.25, filter: 0.08, reverb: 0 },
  lofi: { label: "Lo-Fi", speed: 0.95, filter: -0.55, reverb: 0.15 },
  buildup: { label: "Club Build-Up", speed: 1, filter: 0.6, reverb: 0.2 },
  clean: { label: "Reset to Clean", speed: 1, filter: 0, reverb: 0 },
} as const;
type DjPresetName = keyof typeof DJ_PRESETS;

function buildImpulse(ctx: BaseAudioContext, room: RoomName): AudioBuffer {
  const { decay, tail } = ROOMS[room];
  const len = Math.max(1, Math.floor(ctx.sampleRate * Math.max(0.05, decay)));
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const t = i / len;
      let s = (Math.random() * 2 - 1) * Math.pow(1 - t, tail);
      if (room === "cathedral") { lp = lp * 0.6 + s * 0.4; s = lp; }
      if (room === "tunnel") {
        const echo = Math.floor(ctx.sampleRate * (ch ? 0.13 : 0.11));
        if (i % echo < 200) s += (ch ? 0.5 : 0.6) * Math.pow(1 - t, 1.2);
      }
      d[i] = s;
    }
  }
  return buf;
}

function Index() {
  const navigate = useNavigate();
  const [user, setUser] = useState<{ id: string; name: string; avatar: string | null; email: string } | null>(null);
  const [roles, setRoles] = useState<{ admin: boolean; uploader: boolean }>({ admin: false, uploader: false });
  const [showAdmin, setShowAdmin] = useState(false);
  const canPublish = roles.admin || roles.uploader;
  useEffect(() => {
    if (!user?.id) return;
    void supabase.from("user_roles").select("role").eq("user_id", user.id).then(({ data }) => {
      const r = (data ?? []).map((x) => x.role);
      setRoles({ admin: r.includes("admin"), uploader: r.includes("uploader") });
    });
  }, [user?.id]);
  const [rawTracks, setTracks] = useState<Track[]>([]);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [query, setQuery] = useState("");
  const [view, setView] = useState<View>({ type: "library" });
  const [layoutMode, setLayoutModeState] = useState<"list" | "grid">("list");
  useEffect(() => { const v = localStorage.getItem("dovid-layout"); if (v === "grid" || v === "list") setLayoutModeState(v); }, []);
  const setLayoutMode = (m: "list" | "grid") => { setLayoutModeState(m); localStorage.setItem("dovid-layout", m); };
  const [sortKey, setSortKeyState] = useState<string>("default");
  const [sortDir, setSortDirState] = useState<"asc" | "desc">("asc");
  useEffect(() => { const k = localStorage.getItem("dovid-sort-key"); const d = localStorage.getItem("dovid-sort-dir"); if (k) setSortKeyState(k); if (d === "asc" || d === "desc") setSortDirState(d); }, []);
  const setSortKey = (k: string) => {
    setSortKeyState(k); localStorage.setItem("dovid-sort-key", k);
    const d = ["plays", "duration", "liked", "added"].includes(k) ? "desc" : "asc";
    setSortDirState(d); localStorage.setItem("dovid-sort-dir", d);
  };
  const toggleSortDir = () => { const d = sortDir === "asc" ? "desc" : "asc"; setSortDirState(d); localStorage.setItem("dovid-sort-dir", d); };
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0.8);
  const [muted, setMuted] = useState(false);
  const [shuffle, setShuffle] = useState(false);
  const [repeatMode, setRepeatMode] = useState<"off" | "all" | "one">("off");
  const [recent, setRecent] = useState<string[]>([]);
  const [showQueue, setShowQueue] = useState(false);
  const [showLyrics, setShowLyrics] = useState(false);
  const [queueIds, setQueueIds] = useState<string[]>([]);
  const [playlistQuery, setPlaylistQuery] = useState("");
  const dragIdRef = useRef<string | null>(null);
  const queueDragRef = useRef<string | null>(null);
  const playlistCoverRef = useRef<HTMLInputElement>(null);
  const [addToMenu, setAddToMenu] = useState<string | null>(null);
  const [artistDeleteTarget, setArtistDeleteTarget] = useState<string | null>(null);
  const [selectMode, setSelectMode] = useState(false);
  const [showDupes, setShowDupes] = useState(false);
  const [showMood, setShowMood] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [bulkMenu, setBulkMenu] = useState(false);
  const [bulkArtist, setBulkArtist] = useState<string | null>(null);
  const [visibleCount, setVisibleCount] = useState(120);
  const [loading, setLoading] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showEq, setShowEq] = useState(false);
  const EQ_BANDS = [60, 230, 910, 3600, 14000];
  const EQ_LABELS = ["60Hz", "230Hz", "910Hz", "3.6k", "14k"];
  const EQ_MIN = -24;
  const EQ_MAX = 24;
  const EQ_PRESETS: Record<string, number[]> = {
    Flat: [0, 0, 0, 0, 0],
    "Bass Boost": [8, 5, 1, 0, 0],
    "Bass MAX 💥": [24, 18, 4, 0, 0],
    Vocal: [-2, -1, 4, 5, 2],
    Treble: [0, 0, 1, 5, 8],
    Electronic: [6, 2, -2, 3, 6],
    Acoustic: [4, 3, 1, 2, 3],
  };
  const [eqEnabled, setEqEnabled] = useState(false);
  const [eqGains, setEqGains] = useState<number[]>([0, 0, 0, 0, 0]);
  const [editing, setEditing] = useState<EditingTrack>(null);
  const [showMobileMenu, setShowMobileMenu] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [sidebarReady, setSidebarReady] = useState(false);
  useEffect(() => {
    try { setSidebarOpen(localStorage.getItem("lb-sidebar") !== "closed"); } catch {}
    setSidebarReady(true);
  }, []);
  useEffect(() => {
    if (sidebarReady) { try { localStorage.setItem("lb-sidebar", sidebarOpen ? "open" : "closed"); } catch {} }
  }, [sidebarOpen, sidebarReady]);
  const [artistAvatars, setArtistAvatars] = useState<Record<string, string>>({});
  // Songs show their artist's picture (first artist with a picture) as artwork.
  const tracks = useMemo(() => rawTracks.map((t) => {
    const names = (t.artist || "").split(/\s*(?:,|;|\s+&\s+|\s+feat\.?\s+|\s+ft\.?\s+)\s*/i).map((x) => x.trim()).filter(Boolean);
    const pic = names.map((n) => artistAvatars[n]).find(Boolean);
    return { ...t, cover: trackArtwork(t.cover, pic) };
  }), [rawTracks, artistAvatars]);
  const artistAvatarFileRef = useRef<HTMLInputElement>(null);
  const [editingArtistAvatar, setEditingArtistAvatar] = useState<string | null>(null);
  const [uploadPublic, setUploadPublic] = useState(false);
  const [uploadGenre, setUploadGenre] = useState("");

  const audioRef = useRef<HTMLAudioElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const playerStageRef = useRef<HTMLDivElement>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const spatialRef = useRef<{ panner: PannerNode; dry: GainNode; wet: GainNode; convolver: ConvolverNode; roomGain: GainNode } | null>(null);
  const [spatialOn, setSpatialOn] = useState(false);
  const [spatialPeriod, setSpatialPeriod] = useState(8);
  const [spatialDir, setSpatialDir] = useState<1 | -1>(1);
  const [spatialAngle, setSpatialAngle] = useState(0);
  const [show8d, setShow8d] = useState(false);
  const [showDj, setShowDj] = useState(false);
  const djRef = useRef<{ lp: BiquadFilterNode; hp: BiquadFilterNode; rev: GainNode; gate: GainNode } | null>(null);
  const padBusRef = useRef<AudioNode | null>(null);
  const [djFilter, setDjFilter] = useState(0);
  const [djSpeed, setDjSpeed] = useState(1);
  const [djReverb, setDjReverb] = useState(0);
  const [djPreset, setDjPreset] = useState<DjPresetName | "custom">("clean");
  const djActive = djFilter !== 0 || djSpeed !== 1 || djReverb > 0;
  const [spatialMode, setSpatialMode] = useState<"orbit" | "manual">("orbit");
  const [manualPos, setManualPos] = useState<{ angle: number; radius: number }>({ angle: 0, radius: 1 });
  const [spatialDistance, setSpatialDistance] = useState(1.5);
  const [spatialRoom, setSpatialRoom] = useState<RoomName>("none");
  const [spatialRoomMix, setSpatialRoomMix] = useState(0.5);
  const radarDragRef = useRef(false);
  const dispRadius = spatialMode === "manual" ? manualPos.radius : 1;
  const placeFromPointer = (e: React.PointerEvent<HTMLElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const dx = e.clientX - (rect.left + rect.width / 2);
    const dy = e.clientY - (rect.top + rect.height / 2);
    const angle = Math.atan2(dx, -dy);
    const radius = Math.min(1, Math.max(0.15, Math.hypot(dx, dy) / 64));
    setSpatialMode("manual");
    setManualPos({ angle, radius });
    if (!spatialOn) setSpatialOn(true);
  };
  useEffect(() => {
    try {
      const raw = localStorage.getItem("dovid-8d-v1");
      if (raw) {
        const v = JSON.parse(raw);
        setSpatialPeriod(v.period ?? 8); setSpatialDir(v.dir === -1 ? -1 : 1);
        if (v.mode === "manual") setSpatialMode("manual");
        if (typeof v.distance === "number") setSpatialDistance(v.distance);
        if (v.room && v.room in ROOMS) setSpatialRoom(v.room);
        if (typeof v.roomMix === "number") setSpatialRoomMix(v.roomMix);
        if (v.manual && typeof v.manual.angle === "number") setManualPos(v.manual);
      }
    } catch {}
  }, []);
  const filtersRef = useRef<BiquadFilterNode[]>([]);
  const sourcesRef = useRef<Map<HTMLMediaElement, MediaElementAudioSourceNode>>(new Map());

  // Load user + library
  useEffect(() => {
    (async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) return;
      const meta = u.user.user_metadata ?? {};
      const { data: profile } = await supabase
        .from("profiles")
        .select("display_name, avatar_url")
        .eq("id", u.user.id)
        .maybeSingle();
      setUser({
        id: u.user.id,
        email: u.user.email ?? "",
        name: profile?.display_name ?? meta.full_name ?? meta.name ?? u.user.email?.split("@")[0] ?? "You",
        avatar: profile?.avatar_url ?? meta.avatar_url ?? null,
      });

      const [{ data: tRows }, { data: pRows }, { data: ptRows }, { data: aRows }] = await Promise.all([
        supabase.from("tracks").select("*").eq("user_id", u.user.id).order("created_at", { ascending: false }),
        supabase.from("playlists").select("*").order("created_at", { ascending: true }),
        supabase.from("playlist_tracks").select("playlist_id, track_id, position").order("position", { ascending: true }),
        supabase.from("artist_profiles").select("user_id, name, avatar_url"),
      ]);

      const avMap: Record<string, string> = {};
      // Admin pictures are defaults for everyone; the listener's own picture wins.
      const avRows = ((aRows ?? []) as any[]).filter((r) => r.avatar_url)
        .sort((a, b) => Number(a.user_id === u.user.id) - Number(b.user_id === u.user.id));
      const avPaths = [...new Set(avRows.map((r) => r.avatar_url as string))];
      const avSigned = avPaths.length
        ? await signMediaUrls({ data: { paths: avPaths, ttl: SIGNED_URL_TTL } }).catch(() => ({} as Record<string, string>))
        : ({} as Record<string, string>);
      for (const r of avRows) if (avSigned[r.avatar_url]) avMap[r.name] = avSigned[r.avatar_url]!;
      setArtistAvatars(avMap);

      // resign URLs for any private storage tracks
      const trackPaths = (tRows ?? []).map((t: any) => t.storage_path).filter(Boolean) as string[];
      const signedMap = trackPaths.length
        ? await signMediaUrls({ data: { paths: trackPaths, ttl: SIGNED_URL_TTL } }).catch(() => ({} as Record<string, string>))
        : ({} as Record<string, string>);
      const refreshed = await Promise.all(
        (tRows ?? []).map(async (t: any) => {
          let src = t.src as string;
          if (t.storage_path && signedMap[t.storage_path]) src = signedMap[t.storage_path]!;
          return {
            id: t.id, song: t.song, artist: t.artist, album: t.album,
            cover: trackArtwork(t.cover),
            src, storage_path: t.storage_path, kind: t.kind, liked: t.liked,
            duration: t.duration, plays: t.plays,
            is_public: !!t.is_public, genre: t.genre ?? null, source_track_id: t.source_track_id ?? null,
          } as Track;
        })
      );
      setTracks(refreshed);

      const ptByPlaylist = new Map<string, string[]>();
      (ptRows ?? []).forEach((r: any) => {
        const arr = ptByPlaylist.get(r.playlist_id) ?? [];
        arr.push(r.track_id);
        ptByPlaylist.set(r.playlist_id, arr);
      });
      const withCovers = await Promise.all((pRows ?? []).map(async (p: any) => {
        let cover: string | null = null;
        if (p.cover_url) {
          const { data } = await supabase.storage.from("media").createSignedUrl(p.cover_url, SIGNED_URL_TTL);
          cover = data?.signedUrl ?? null;
        }
        return { id: p.id, name: p.name, trackIds: ptByPlaylist.get(p.id) ?? [], coverPath: p.cover_url ?? null, cover } as Playlist;
      }));
      setPlaylists(withCovers);

      try {
        const r = localStorage.getItem(RECENT_KEY);
        if (r) setRecent(JSON.parse(r));
        const e = localStorage.getItem(EQ_KEY);
        if (e) {
          const parsed = JSON.parse(e);
          if (Array.isArray(parsed.gains) && parsed.gains.length === 5) setEqGains(parsed.gains);
          if (typeof parsed.enabled === "boolean") setEqEnabled(parsed.enabled);
        }
      } catch {}
      setLoading(false);
    })();
  }, []);

  useEffect(() => {
    try { localStorage.setItem(RECENT_KEY, JSON.stringify(recent)); } catch {}
  }, [recent]);

  useEffect(() => {
    try { localStorage.setItem(EQ_KEY, JSON.stringify({ gains: eqGains, enabled: eqEnabled })); } catch {}
  }, [eqGains, eqEnabled]);

  const tracksRef = useRef<Track[]>([]);
  useEffect(() => { tracksRef.current = tracks; }, [tracks]);
  const playlistsRef = useRef<Playlist[]>([]);
  useEffect(() => { playlistsRef.current = playlists; }, [playlists]);
  const uploadMetaRef = useRef<{ isPublic: boolean; genre: string | null }>({ isPublic: false, genre: null });
  useEffect(() => { uploadMetaRef.current = { isPublic: uploadPublic && canPublish, genre: uploadGenre.trim() || null }; }, [uploadPublic, uploadGenre, canPublish]);
  useEffect(() => {
    try { localStorage.setItem(UPLOAD_META_KEY, JSON.stringify({ isPublic: uploadPublic, genre: uploadGenre })); } catch {}
  }, [uploadPublic, uploadGenre]);
  useEffect(() => {
    try {
      const raw = localStorage.getItem(UPLOAD_META_KEY);
      if (raw) {
        const p = JSON.parse(raw);
        if (typeof p.isPublic === "boolean") setUploadPublic(p.isPublic);
        if (typeof p.genre === "string") setUploadGenre(p.genre);
      }
    } catch {}
  }, []);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(SELECTION_KEY);
      if (raw) { const p = JSON.parse(raw); if (Array.isArray(p.ids)) setSelected(p.ids); if (p.mode) setSelectMode(true); }
    } catch {}
  }, []);
  useEffect(() => {
    try { localStorage.setItem(SELECTION_KEY, JSON.stringify({ ids: selected, mode: selectMode })); } catch {}
  }, [selected, selectMode]);

  const current = tracks.find((t) => t.id === currentId) ?? null;
  const display = current ?? {
    id: "_empty", song: "Nothing playing", artist: "Upload a song or music video to start",
    album: "", cover: lchaimLogo, src: "", storage_path: null, kind: "audio" as const, liked: false,
    duration: null, plays: 0, is_public: false, genre: null, source_track_id: null,
  };
  const isVideo = current?.kind === "video";
  const activePlaylist = view.type === "playlist" ? playlists.find((p) => p.id === view.id) : null;

  const splitArtists = (s: string): string[] => {
    const parts = (s || "Unknown").split(/\s*(?:,|;|\s+&\s+|\s+feat\.?\s+|\s+ft\.?\s+)\s*/i)
      .map((x) => x.trim()).filter(Boolean);
    return parts.length ? parts : ["Unknown"];
  };

  const artistGroups = useMemo(() => {
    const map = new Map<string, number>();
    tracks.forEach((t) => splitArtists(t.artist).forEach((n) => map.set(n, (map.get(n) ?? 0) + 1)));
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [tracks]);

  const filtered = useMemo(() => {
    let list = tracks;
    if (view.type === "favorites") list = list.filter((t) => t.liked);
    else if (view.type === "recent") list = recent.map((id) => tracks.find((t) => t.id === id)!).filter(Boolean);
    else if (view.type === "trending") list = [...list].sort((a, b) => (b.plays ?? 0) - (a.plays ?? 0));
    else if (view.type === "playlist" && activePlaylist) {
      list = activePlaylist.trackIds.map((id) => tracks.find((t) => t.id === id)!).filter(Boolean);
    } else if (view.type === "artist") {
      list = list.filter((t) => splitArtists(t.artist).includes(view.name));
    }
    const term = view.type === "playlist" ? (playlistQuery || query) : query;
    if (term) {
      const q = term.toLowerCase();
      list = list.filter((t) => t.song.toLowerCase().includes(q) || t.artist.toLowerCase().includes(q) || t.album.toLowerCase().includes(q));
    }
    if (sortKey !== "default") {
      const idx = new Map(tracks.map((t, i) => [t.id, i]));
      const dir = sortDir === "asc" ? 1 : -1;
      const cmp: Record<string, (a: Track, b: Track) => number> = {
        title: (a, b) => a.song.localeCompare(b.song, undefined, { sensitivity: "base" }),
        artist: (a, b) => a.artist.localeCompare(b.artist, undefined, { sensitivity: "base" }) || a.song.localeCompare(b.song),
        added: (a, b) => (idx.get(b.id) ?? 0) - (idx.get(a.id) ?? 0),
        plays: (a, b) => (a.plays ?? 0) - (b.plays ?? 0),
        duration: (a, b) => (a.duration ?? 0) - (b.duration ?? 0),
        liked: (a, b) => Number(a.liked) - Number(b.liked),
      };
      const f = cmp[sortKey];
      if (f) list = [...list].sort((a, b) => f(a, b) * dir);
    }
    return list;
  }, [tracks, view, recent, query, playlistQuery, activePlaylist, sortKey, sortDir]);

  // reset in-playlist search when switching playlists
  useEffect(() => { setPlaylistQuery(""); }, [view.type === "playlist" ? view.id : view.type]);

  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = muted ? 0 : volume;
    if (videoRef.current) videoRef.current.volume = muted ? 0 : volume;
  }, [volume, muted]);

  useEffect(() => {
    const el = isVideo ? videoRef.current : audioRef.current;
    const other = isVideo ? audioRef.current : videoRef.current;
    // Make sure the inactive player is fully stopped so two songs never overlap
    if (other && other !== el && !other.paused) { other.pause(); }
    if (!el) return;
    if (playing) {
      el.play().catch((err: unknown) => {
        // AbortError just means a newer song interrupted this one — not a real failure
        if ((err as { name?: string })?.name === "AbortError") return;
        setPlaying(false);
      });
    } else el.pause();
  }, [playing, currentId, isVideo]);

  // When the track changes, stop the old sound right away
  const prevIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (prevIdRef.current && prevIdRef.current !== currentId) {
      [audioRef.current, videoRef.current].forEach((m) => {
        if (m && m.src && !m.paused && (m === audioRef.current ? isVideo : !isVideo)) { m.pause(); }
      });
    }
    prevIdRef.current = currentId;
  }, [currentId, isVideo]);

  const playTrack = useCallback((id: string) => {
    setCurrentId(id);
    setPlaying(true);
    setProgress(0);
    setRecent((r) => [id, ...r.filter((x) => x !== id)].slice(0, 12));
    setTracks((ts) => ts.map((t) => (t.id === id ? { ...t, plays: (t.plays ?? 0) + 1 } : t)));
    supabase.rpc; // placeholder noop
    supabase.from("tracks").update({ plays: (tracks.find(t => t.id === id)?.plays ?? 0) + 1 }).eq("id", id).then(() => {});
  }, [tracks]);

  // Infinite Radio — keeps music going after the queue ends (local, zero credits)
  const [radioOn, setRadioOn] = useState(false);
  useEffect(() => { try { setRadioOn(localStorage.getItem("dovid-radio") === "1"); } catch {} }, []);
  const toggleRadio = () => setRadioOn((r) => {
    const n = !r; try { localStorage.setItem("dovid-radio", n ? "1" : "0"); } catch {}
    toast(n ? "∞ Infinite Radio on — music won't stop" : "Infinite Radio off");
    return n;
  });
  const radioHistoryRef = useRef<string[]>([]);
  useEffect(() => {
    if (!currentId) return;
    radioHistoryRef.current = [currentId, ...radioHistoryRef.current.filter((x) => x !== currentId)].slice(0, 25);
  }, [currentId]);

  // Playback context — when a song is started from a playlist, only that playlist plays
  const [contextIds, setContextIds] = useState<string[] | null>(null);
  const playFromView = (id: string) => {
    const next = view.type === "playlist" ? filtered.map((t) => t.id) : null;
    const same = JSON.stringify(next) === JSON.stringify(contextIds);
    if (!same) { setContextIds(next); setQueueIds([]); }
    playTrack(id);
  };

  // Playback queue — user-reorderable order over the library (or active playlist)
  const queue = useMemo(() => {
    const byId = new Map(tracks.map((t) => [t.id, t] as const));
    const base = contextIds ? (contextIds.map((id) => byId.get(id)).filter(Boolean) as Track[]) : tracks;
    const baseIds = new Set(base.map((t) => t.id));
    const ordered = queueIds.map((id) => byId.get(id)).filter((t): t is Track => !!t && baseIds.has(t.id));
    const seen = new Set(ordered.map((t) => t.id));
    return [...ordered, ...base.filter((t) => !seen.has(t.id))];
  }, [tracks, queueIds, contextIds]);

  const reorderQueue = (fromId: string, toId: string) => {
    if (fromId === toId) return;
    const ids = queue.map((t) => t.id);
    const from = ids.indexOf(fromId);
    const to = ids.indexOf(toId);
    if (from < 0 || to < 0) return;
    ids.splice(to, 0, ids.splice(from, 1)[0]);
    setQueueIds(ids);
  };

  const removeFromQueue = (id: string) => setQueueIds(queue.map((t) => t.id).filter((x) => x !== id));

  const handleNext = () => {
    if (queue.length === 0) return;
    const idx = queue.findIndex((t) => t.id === currentId);
    if (shuffle && queue.length > 1) {
      const pool = queue.filter((t) => t.id !== currentId);
      playTrack(pool[Math.floor(Math.random() * pool.length)].id);
      return;
    }
    const isLast = idx === queue.length - 1;
    if (isLast && repeatMode === "off") {
      const seed = queue[idx];
      const pick = radioOn && seed ? pickRadioTrack(seed, tracks, radioHistoryRef.current) : null;
      if (pick) {
        if (contextIds) setContextIds([...contextIds, pick.id]);
        toast(`∞ Radio: ${pick.song}`);
        playTrack(pick.id);
        return;
      }
      setPlaying(false); return;
    }
    playTrack(queue[(idx + 1) % queue.length].id);
  };
  const handlePrev = () => {
    if (queue.length === 0) return;
    if (progress > 3) {
      setProgress(0);
      if (audioRef.current) audioRef.current.currentTime = 0;
      if (videoRef.current) videoRef.current.currentTime = 0;
      return;
    }
    const idx = queue.findIndex((t) => t.id === currentId);
    playTrack(queue[(idx - 1 + queue.length) % queue.length].id);
  };

  const handleEnded = () => {
    if (repeatMode === "one") {
      const el = isVideo ? videoRef.current : audioRef.current;
      if (el) { el.currentTime = 0; void el.play(); setProgress(0); setPlaying(true); }
      return;
    }
    handleNext();
  };

  // Headphone / Bluetooth / lock-screen media buttons (Media Session API)
  const mediaHandlersRef = useRef({ next: handleNext, prev: handlePrev });
  mediaHandlersRef.current = { next: handleNext, prev: handlePrev };
  useEffect(() => {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return;
    const ms = navigator.mediaSession;
    const el = () => (isVideo ? videoRef.current : audioRef.current);
    const set = (a: MediaSessionAction, h: MediaSessionActionHandler | null) => { try { ms.setActionHandler(a, h); } catch {} };
    set("play", () => setPlaying(true));
    set("pause", () => setPlaying(false));
    set("stop", () => setPlaying(false));
    set("nexttrack", () => mediaHandlersRef.current.next());
    set("previoustrack", () => mediaHandlersRef.current.prev());
    set("seekforward", (d) => { const m = el(); if (m) m.currentTime = Math.min(m.duration || 0, m.currentTime + (d.seekOffset ?? 10)); });
    set("seekbackward", (d) => { const m = el(); if (m) m.currentTime = Math.max(0, m.currentTime - (d.seekOffset ?? 10)); });
    set("seekto", (d) => { const m = el(); if (m && d.seekTime != null) m.currentTime = d.seekTime; });
  }, [isVideo]);
  useEffect(() => {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator) || !current) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: current.song, artist: current.artist, album: current.album,
        artwork: current.cover ? [{ src: current.cover, sizes: "512x512" }] : [],
      });
    } catch {}
  }, [current?.id, current?.song, current?.artist, current?.album, current?.cover]);
  useEffect(() => {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return;
    navigator.mediaSession.playbackState = playing ? "playing" : "paused";
  }, [playing]);
  useEffect(() => {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator) || !duration || !isFinite(duration)) return;
    try { navigator.mediaSession.setPositionState({ duration, position: Math.min(progress, duration), playbackRate: 1 }); } catch {}
  }, [Math.floor(progress), duration]);

  const upload = useUploadManager({
    userId: user?.id ?? null,
    getExisting: useCallback(() => tracksRef.current.map((t) => ({ id: t.id, song: t.song, artist: t.artist, kind: t.kind, storage_path: t.storage_path })), []),
    onAdded: useCallback((t: any) => {
      setTracks((prev) => [t as Track, ...prev]);
    }, []),
    onReplaced: useCallback((trackId: string, src: string, storagePath: string) => {
      setTracks((prev) => prev.map((x) => (x.id === trackId ? { ...x, src, storage_path: storagePath } : x)));
    }, []),
    getUploadMeta: useCallback(() => uploadMetaRef.current, []),
  });
  const uploading = upload.items.some((i) => i.status === "uploading" || i.status === "queued");

  // ---- Community library (public uploads) ----
  const savedSourceIds = useMemo(() => {
    const s = new Set<string>();
    tracks.forEach((t) => {
      if (t.source_track_id) s.add(t.source_track_id);
      s.add(t.id);
    });
    return s;
  }, [tracks]);

  const addFromPublic = useCallback(
    async (pt: PublicTrack, opts?: { play?: boolean }): Promise<string | null> => {
      if (!user) return null;
      const existing = tracksRef.current.find((t) => t.source_track_id === pt.id || t.id === pt.id);
      if (existing) {
        if (opts?.play) playTrack(existing.id);
        return existing.id;
      }
      let src = "";
      if (pt.storage_path) {
        const m = await signMediaUrls({ data: { paths: [pt.storage_path], ttl: SIGNED_URL_TTL } }).catch(() => ({} as Record<string, string>));
        src = m[pt.storage_path] ?? "";
      }
      const { data: row, error } = await supabase
        .from("tracks")
        .insert({
          user_id: user.id,
          song: pt.song,
          artist: pt.artist,
          album: pt.album,
          cover: pt.cover,
          src,
          storage_path: pt.storage_path,
          kind: pt.kind,
          duration: pt.duration,
          genre: pt.genre,
          is_public: false,
          source_track_id: pt.id,
        })
        .select()
        .single();
      if (error || !row) return null;
      const track: Track = {
        id: row.id,
        song: row.song,
        artist: row.artist,
        album: row.album,
        cover: trackArtwork(row.cover),
        src,
        storage_path: row.storage_path,
        kind: row.kind as "audio" | "video",
        liked: row.liked,
        duration: row.duration,
        plays: row.plays,
        is_public: !!row.is_public,
        genre: row.genre ?? null,
        source_track_id: row.source_track_id ?? null,
      };
      setTracks((prev) => [track, ...prev]);
      tracksRef.current = [track, ...tracksRef.current];
      if (opts?.play) playTrack(track.id);
      return track.id;
    },
    [user, playTrack],
  );

  const addManyFromPublic = useCallback(async (pts: PublicTrack[]) => {
    const fresh = pts.filter((pt) => pt.uploader_id !== user?.id && !tracksRef.current.some((t) => t.source_track_id === pt.id || t.id === pt.id));
    if (fresh.length === 0) { toast.info("You already have all of these songs"); return; }
    const t0 = toast.loading(`Adding ${fresh.length} songs…`);
    let n = 0;
    for (const pt of fresh) if (await addFromPublic(pt)) n++;
    toast.success(`${n} song${n !== 1 ? "s" : ""} added to My Songs`, { id: t0 });
  }, [addFromPublic, user]);

  const addPublicToPlaylist = useCallback(
    async (playlistId: string, pt: PublicTrack) => {
      const trackId = await addFromPublic(pt);
      if (!trackId) return;
      const pl = playlistsRef.current.find((p) => p.id === playlistId);
      if (!pl) return;
      if (pl.trackIds.includes(trackId)) {
        toast.info(`Already in ${pl.name}`);
        return;
      }
      setPlaylists((pls) => pls.map((p) => (p.id === playlistId ? { ...p, trackIds: [...p.trackIds, trackId] } : p)));
      await supabase.from("playlist_tracks").insert({ playlist_id: playlistId, track_id: trackId, position: pl.trackIds.length });
      toast.success(`1 song added to ${pl.name}`);
    },
    [addFromPublic],
  );

  // Multi-select: add every selected public item to ONE playlist in a single action,
  // preserving the selection order and skipping items already in the playlist.
  const addManyPublicToPlaylist = useCallback(
    async (playlistId: string, pts: PublicTrack[]) => {
      const pl = playlistsRef.current.find((p) => p.id === playlistId);
      if (!pl) return;
      const ids: string[] = [];
      for (const pt of pts) {
        const trackId = await addFromPublic(pt);
        if (trackId && !ids.includes(trackId)) ids.push(trackId);
      }
      const fresh = ids.filter((id) => !pl.trackIds.includes(id));
      if (fresh.length === 0) {
        toast.info(`Already in ${pl.name}`);
        return;
      }
      setPlaylists((pls) => pls.map((p) => (p.id === playlistId ? { ...p, trackIds: [...p.trackIds, ...fresh] } : p)));
      await supabase.from("playlist_tracks").insert(
        fresh.map((track_id, i) => ({ playlist_id: playlistId, track_id, position: pl.trackIds.length + i })),
      );
      const skipped = ids.length - fresh.length;
      toast.success(
        `${fresh.length} ${fresh.length === 1 ? "song" : "songs"} added to ${pl.name}` +
          (skipped > 0 ? ` · ${skipped} already there` : ""),
      );
    },
    [addFromPublic],
  );

  const toggleTrackPublic = async (id: string) => {
    const t = tracks.find((x) => x.id === id);
    if (!t) return;
    const nv = !t.is_public;
    if (nv && t.source_track_id) {
      toast.error("This song came from Public — it's already shared, so it can't be shared again.");
      return;
    }
    if (nv && !roles.admin && !roles.uploader) {
      toast.error("Only approved uploaders can share to Public Songs & Videos. Your song stays private.");
      return;
    }
    setTracks((ts) => ts.map((x) => (x.id === id ? { ...x, is_public: nv } : x)));
    const { error } = await supabase.from("tracks").update({ is_public: nv }).eq("id", id);
    if (error) {
      setTracks((ts) => ts.map((x) => (x.id === id ? { ...x, is_public: !nv } : x)));
      toast.error("Couldn't change who can see this song");
    }
  };

  const publicCatalogRef = useRef<{ at: number; list: PublicTrack[] } | null>(null);
  const loadPublicCatalog = async (): Promise<PublicTrack[]> => {
    const c = publicCatalogRef.current;
    if (c && Date.now() - c.at < 5 * 60_000) return c.list;
    const all: PublicTrack[] = [];
    for (let off = 0; off < 5000; off += 100) {
      const { data, error } = await supabase.rpc("browse_public_tracks_v2", { _search: "", _kind: "all", _genre: "all", _sort: "recent", _limit: 100, _offset: off });
      if (error) break;
      const list = (data ?? []) as PublicTrack[];
      all.push(...list);
      if (list.length < 100) break;
    }
    publicCatalogRef.current = { at: Date.now(), list: all };
    return all;
  };

  // "New since you last looked" counters for Public Songs / Public Videos
  const [publicSeen, setPublicSeen] = useState<{ audio?: string; video?: string } | null>(null);
  const [newCounts, setNewCounts] = useState<{ audio: number; video: number }>({ audio: 0, video: 0 });
  const [newSince, setNewSince] = useState<string | null>(null);
  const seenKey = user?.id ? `lb-public-seen:${user.id}` : null;
  useEffect(() => {
    if (!seenKey) return;
    try { setPublicSeen(JSON.parse(localStorage.getItem(seenKey) ?? "{}")); } catch { setPublicSeen({}); }
  }, [seenKey]);
  const sinceFor = (k: "audio" | "video") => publicSeen?.[k] ?? new Date(Date.now() - 48 * 3600_000).toISOString();
  const refreshNewCounts = useCallback(async () => {
    if (!publicSeen || !user?.id) return;
    const count = async (k: "audio" | "video") => {
      const since = publicSeen[k] ?? new Date(Date.now() - 48 * 3600_000).toISOString();
      const { data } = await supabase.rpc("browse_public_tracks_v2", { _search: "", _kind: k, _genre: "all", _sort: "recent", _limit: 100, _offset: 0 });
      return ((data ?? []) as PublicTrack[]).filter((t) => Date.parse(t.created_at) > Date.parse(since) && t.uploader_id !== user.id).length;
    };
    const [audio, video] = await Promise.all([count("audio"), count("video")]);
    setNewCounts({ audio, video });
  }, [publicSeen, user?.id]);
  useEffect(() => {
    void refreshNewCounts();
    const onFocus = () => void refreshNewCounts();
    window.addEventListener("focus", onFocus);
    const iv = setInterval(onFocus, 3 * 60_000);
    return () => { window.removeEventListener("focus", onFocus); clearInterval(iv); };
  }, [refreshNewCounts]);

  useEffect(() => {
    if (!seenKey || !publicSeen) return;
    if (view.type !== "public-songs" && view.type !== "public-videos") return;
    const k = view.type === "public-videos" ? "video" : "audio";
    setNewSince(sinceFor(k));
    const next = { ...publicSeen, [k]: new Date().toISOString() };
    try { localStorage.setItem(seenKey, JSON.stringify(next)); } catch {}
    setNewCounts((c) => ({ ...c, [k]: 0 }));
    setPublicSeen(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view.type, seenKey, publicSeen === null]);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (files.length === 0) return;
    const borrowed = tracksRef.current.filter((t) => t.source_track_id);
    let others: PublicTrack[] = [];
    try { others = (await loadPublicCatalog()).filter((pt) => pt.uploader_id !== user?.id); } catch {}
    const blocked: { file: File; match: string; where: string }[] = [];
    for (const f of files) {
      let kind: "audio" | "video";
      try { kind = await detectMediaKind(f); }
      catch (error) { toast.error(error instanceof Error ? error.message : "Unrecognized music or video file"); continue; }
      const b = findRenamedMatch(f.name, borrowed, kind);
      if (b) { blocked.push({ file: f, match: b.song, where: "your library (from Public)" }); continue; }
      const p = findRenamedMatch(f.name, others, kind);
      if (p) blocked.push({ file: f, match: p.song, where: "Public" });
    }
    if (blocked.length === 1) {
      const b = blocked[0];
      if (b) toast.error(`"${b.file.name}" looks like "${b.match}" already in ${b.where}.`, {
        action: { label: "Upload anyway", onClick: () => void upload.addFiles([b.file]) },
        duration: 15000,
      });
    } else if (blocked.length > 1) {
      toast.error(`${blocked.length} files were held back — they look like songs already in Public or your library.`, {
        description: blocked.slice(0, 5).map((b) => `${b.file.name} → ${b.match}`).join("\n"),
        action: { label: "Upload anyway", onClick: () => void upload.addFiles(blocked.map((b) => b.file)) },
        duration: 15000,
      });
    }
    const ok = files.filter((f) => !blocked.some((b) => b.file === f));
    if (ok.length) await upload.addFiles(ok);
  };

  const toggleSelect = (id: string) =>
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  const addManyToPlaylist = async (playlistId: string, trackIds: string[]) => {
    const pl = playlists.find((p) => p.id === playlistId);
    if (!pl) return;
    setBulkMenu(false);
    // keep the on-screen order of the selected items
    const order = tracks.map((t) => t.id);
    const ordered = [...new Set(trackIds)].sort((a, b) => order.indexOf(a) - order.indexOf(b));
    const fresh = ordered.filter((id) => !pl.trackIds.includes(id));
    if (fresh.length === 0) { toast.info(`Already in ${pl.name}`); return; }
    setPlaylists((pls) => pls.map((p) => (p.id === playlistId ? { ...p, trackIds: [...p.trackIds, ...fresh] } : p)));
    await supabase.from("playlist_tracks").insert(
      fresh.map((track_id, i) => ({ playlist_id: playlistId, track_id, position: pl.trackIds.length + i })),
    );
    const skipped = ordered.length - fresh.length;
    toast.success(
      `${fresh.length} ${fresh.length === 1 ? "song" : "songs"} added to ${pl.name}` +
        (skipped > 0 ? ` · ${skipped} already there` : ""),
    );
  };

  const downloadTracks = async (ids: string[]) => {
    for (const id of ids) {
      const t = tracks.find((x) => x.id === id);
      if (!t) continue;
      await downloadTrack(t);
      await new Promise((r) => setTimeout(r, 400));
    }
  };

  const deleteMany = async (ids: string[]) => {
    if (ids.length === 0) return;
    if (!confirm(`Delete ${ids.length} track${ids.length !== 1 ? "s" : ""} from your library?`)) return;
    const paths = tracks.filter((t) => ids.includes(t.id) && t.storage_path).map((t) => t.storage_path!);
    setTracks((ts) => ts.filter((x) => !ids.includes(x.id)));
    setPlaylists((pls) => pls.map((p) => ({ ...p, trackIds: p.trackIds.filter((x) => !ids.includes(x)) })));
    setSelected([]);
    if (currentId && ids.includes(currentId)) { setCurrentId(null); setPlaying(false); }
    await supabase.from("tracks").delete().in("id", ids);
    if (paths.length) await supabase.storage.from("media").remove(paths);
  };

  const toggleLike = async (id: string) => {
    const t = tracks.find((x) => x.id === id);
    if (!t) return;
    const nv = !t.liked;
    setTracks((ts) => ts.map((x) => (x.id === id ? { ...x, liked: nv } : x)));
    await supabase.from("tracks").update({ liked: nv }).eq("id", id);
  };

  const deleteTrack = async (id: string) => {
    if (!confirm("Delete this track from your library?")) return;
    const t = tracks.find((x) => x.id === id);
    setTracks((ts) => ts.filter((x) => x.id !== id));
    setPlaylists((pls) => pls.map((p) => ({ ...p, trackIds: p.trackIds.filter((x) => x !== id) })));
    setRecent((r) => r.filter((x) => x !== id));
    if (currentId === id) { setCurrentId(null); setPlaying(false); }
    await supabase.from("tracks").delete().eq("id", id);
    if (t?.storage_path) await supabase.storage.from("media").remove([t.storage_path]);
  };

  const saveTrackEdits = async () => {
    if (!editing) return;
    const { id, song, artist, album } = editing;
    const cleanSong = song.trim() || "Untitled";
    const cleanArtist = artist.trim() || "Unknown";
    const cleanAlbum = album.trim() || "Local Files";
    setTracks((ts) => ts.map((x) => (x.id === id ? { ...x, song: cleanSong, artist: cleanArtist, album: cleanAlbum } : x)));
    setEditing(null);
    await supabase.from("tracks").update({ song: cleanSong, artist: cleanArtist, album: cleanAlbum }).eq("id", id);
  };

  const assignTracksToArtist = async (trackIds: string[], artistName: string) => {
    const name = artistName.trim() || "Unknown";
    setTracks((ts) => ts.map((x) => (trackIds.includes(x.id) ? { ...x, artist: name } : x)));
    await supabase.from("tracks").update({ artist: name }).in("id", trackIds);
  };

  const removeTrackFromArtist = async (trackId: string, artistName: string) => {
    const t = tracks.find((x) => x.id === trackId);
    if (!t) return;
    const remaining = splitArtists(t.artist).filter((a) => a !== artistName);
    const next = remaining.length ? remaining.join(", ") : "Unknown";
    setTracks((ts) => ts.map((x) => (x.id === trackId ? { ...x, artist: next } : x)));
    await supabase.from("tracks").update({ artist: next }).eq("id", trackId);
  };

  const renameArtist = async (oldName: string) => {
    if (!user) return;
    const newName = prompt(`Rename "${oldName}" to:`, oldName)?.trim();
    if (!newName || newName === oldName) return;
    const affected = tracks.filter((t) => splitArtists(t.artist).includes(oldName));
    const updates = affected.map((t) => {
      const parts = splitArtists(t.artist).map((a) => (a === oldName ? newName : a));
      const dedup = [...new Set(parts)];
      return { id: t.id, artist: dedup.join(", ") };
    });
    setTracks((ts) => ts.map((x) => {
      const u = updates.find((y) => y.id === x.id);
      return u ? { ...x, artist: u.artist } : x;
    }));
    await Promise.all(updates.map((u) => supabase.from("tracks").update({ artist: u.artist }).eq("id", u.id)));
    // move avatar mapping locally
    setArtistAvatars((m) => {
      if (!m[oldName]) return m;
      const { [oldName]: av, ...rest } = m;
      return { ...rest, [newName]: av };
    });
    await supabase.from("artist_profiles").update({ name: newName, updated_at: new Date().toISOString() })
      .eq("user_id", user.id).eq("name", oldName);
    if (view.type === "artist" && view.name === oldName) setView({ type: "artist", name: newName });
  };

  const deleteArtist = (name: string) => setArtistDeleteTarget(name);
  const artistDeleteSongs = artistDeleteTarget ? tracks.filter((t) => splitArtists(t.artist).includes(artistDeleteTarget)) : [];

  const performDeleteArtist = async (name: string, alsoSongsWanted: boolean) => {
    if (!user) return;
    const affected = tracks.filter((t) => splitArtists(t.artist).includes(name));
    const alsoSongs = affected.length > 0 && alsoSongsWanted;
    if (alsoSongs) {
      const ids = affected.map((t) => t.id);
      const paths = affected.map((t) => t.storage_path).filter(Boolean) as string[];
      setTracks((ts) => ts.filter((x) => !ids.includes(x.id)));
      setPlaylists((pls) => pls.map((p) => ({ ...p, trackIds: p.trackIds.filter((x) => !ids.includes(x)) })));
      setRecent((r) => r.filter((x) => !ids.includes(x)));
      if (currentId && ids.includes(currentId)) { setCurrentId(null); setPlaying(false); }
      await supabase.from("tracks").delete().in("id", ids);
      if (paths.length) await supabase.storage.from("media").remove(paths);
    } else {
      const updates = affected.map((t) => {
        const rest = splitArtists(t.artist).filter((a) => a !== name);
        return { id: t.id, artist: rest.length ? rest.join(", ") : "Unknown" };
      });
      setTracks((ts) => ts.map((x) => { const u = updates.find((y) => y.id === x.id); return u ? { ...x, artist: u.artist } : x; }));
      await Promise.all(updates.map((u) => supabase.from("tracks").update({ artist: u.artist }).eq("id", u.id)));
    }
    setArtistAvatars((m) => { const { [name]: _, ...rest } = m; return rest; });
    await supabase.from("artist_profiles").delete().eq("user_id", user.id).eq("name", name);
    setView({ type: "library" });
    toast.success(alsoSongs ? `Deleted ${name} and ${affected.length} songs` : `Removed artist ${name}`);
  };

  const triggerArtistAvatarUpload = (artistName: string) => {
    setEditingArtistAvatar(artistName);
    artistAvatarFileRef.current?.click();
  };

  const handleArtistAvatarFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const name = editingArtistAvatar;
    e.target.value = "";
    if (!file || !name || !user) return;
    if (!file.type.startsWith("image/")) return;
    const ext = file.name.split(".").pop()?.toLowerCase() ?? "jpg";
    const safe = name.replace(/[^a-z0-9]+/gi, "-").toLowerCase() || "artist";
    const path = `${user.id}/artists/${safe}-${Date.now()}.${ext}`;
    const { error: upErr } = await supabase.storage.from("media").upload(path, file, { upsert: true, contentType: file.type });
    if (upErr) return;
    await supabase.from("artist_profiles").upsert(
      { user_id: user.id, name, avatar_url: path, updated_at: new Date().toISOString() },
      { onConflict: "user_id,name" },
    );
    const { data: signed } = await supabase.storage.from("media").createSignedUrl(path, SIGNED_URL_TTL);
    if (signed?.signedUrl) setArtistAvatars((m) => ({ ...m, [name]: signed.signedUrl }));
    setEditingArtistAvatar(null);
  };

  const createPlaylist = async () => {
    if (!user) return;
    const name = prompt("Name your playlist");
    if (!name?.trim()) return;
    const { data, error } = await supabase
      .from("playlists")
      .insert({ user_id: user.id, name: name.trim() })
      .select()
      .single();
    if (error || !data) return;
    const pl: Playlist = { id: data.id, name: data.name, trackIds: [] };
    setPlaylists((p) => [...p, pl]);
    setView({ type: "playlist", id: pl.id });
  };

  const createAiPlaylist = async (name: string, trackIds: string[]) => {
    if (!user) return;
    const { data, error } = await supabase.from("playlists").insert({ user_id: user.id, name }).select().single();
    if (error || !data) { toast.error("Couldn't save the playlist"); return; }
    const { error: e2 } = await supabase.from("playlist_tracks").insert(
      trackIds.map((track_id, position) => ({ playlist_id: data.id, track_id, position })),
    );
    if (e2) toast.error("Some songs couldn't be added");
    setPlaylists((p) => [...p, { id: data.id, name: data.name, trackIds }]);
    setView({ type: "playlist", id: data.id });
    toast.success(`${trackIds.length} songs added to ${data.name}`);
  };

  const deletePlaylist = async (id: string) => {
    if (!confirm("Delete this playlist?")) return;
    setPlaylists((p) => p.filter((x) => x.id !== id));
    if (view.type === "playlist" && view.id === id) setView({ type: "library" });
    await supabase.from("playlists").delete().eq("id", id);
  };

  const addTrackToPlaylist = async (playlistId: string, trackId: string) => {
    const pl = playlists.find((p) => p.id === playlistId);
    if (!pl || pl.trackIds.includes(trackId)) { setAddToMenu(null); return; }
    setPlaylists((pls) => pls.map((p) => (p.id === playlistId ? { ...p, trackIds: [...p.trackIds, trackId] } : p)));
    setAddToMenu(null);
    await supabase.from("playlist_tracks").insert({ playlist_id: playlistId, track_id: trackId, position: pl.trackIds.length });
  };

  const removeFromPlaylist = async (playlistId: string, trackId: string) => {
    setPlaylists((pls) => pls.map((p) => (p.id === playlistId ? { ...p, trackIds: p.trackIds.filter((x) => x !== trackId) } : p)));
    await supabase.from("playlist_tracks").delete().eq("playlist_id", playlistId).eq("track_id", trackId);
  };

  const renamePlaylist = async (id: string) => {
    const pl = playlists.find((p) => p.id === id);
    if (!pl) return;
    const name = prompt("Rename playlist", pl.name)?.trim();
    if (!name || name === pl.name) return;
    setPlaylists((pls) => pls.map((p) => (p.id === id ? { ...p, name } : p)));
    await supabase.from("playlists").update({ name }).eq("id", id);
  };

  const triggerPlaylistCover = () => playlistCoverRef.current?.click();

  const handlePlaylistCoverFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !user || view.type !== "playlist") return;
    if (!file.type.startsWith("image/")) return;
    const playlistId = view.id;
    const ext = file.name.split(".").pop()?.toLowerCase() ?? "jpg";
    const path = `${user.id}/playlists/${playlistId}-${Date.now()}.${ext}`;
    const { error: upErr } = await supabase.storage.from("media").upload(path, file, { upsert: true, contentType: file.type });
    if (upErr) return;
    const { error } = await supabase.from("playlists").update({ cover_url: path }).eq("id", playlistId);
    if (error) return;
    const { data: signed } = await supabase.storage.from("media").createSignedUrl(path, SIGNED_URL_TTL);
    setPlaylists((pls) => pls.map((p) => (p.id === playlistId ? { ...p, coverPath: path, cover: signed?.signedUrl ?? null } : p)));
  };

  const persistPlaylistOrder = async (playlistId: string, trackIds: string[]) => {
    await supabase.from("playlist_tracks").upsert(
      trackIds.map((track_id, i) => ({ playlist_id: playlistId, track_id, position: i })),
      { onConflict: "playlist_id,track_id" },
    );
  };

  const reorderPlaylist = async (playlistId: string, fromId: string, toId: string) => {
    if (fromId === toId) return;
    const pl = playlists.find((p) => p.id === playlistId);
    if (!pl) return;
    const ids = [...pl.trackIds];
    const from = ids.indexOf(fromId);
    const to = ids.indexOf(toId);
    if (from < 0 || to < 0) return;
    ids.splice(to, 0, ids.splice(from, 1)[0]);
    setPlaylists((pls) => pls.map((p) => (p.id === playlistId ? { ...p, trackIds: ids } : p)));
    await persistPlaylistOrder(playlistId, ids);
  };



  const seekToClientX = (clientX: number, rect: DOMRect) => {
    if (!current) return;
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const t = ratio * (duration || 200);
    setProgress(t);
    if (audioRef.current) audioRef.current.currentTime = t;
    if (videoRef.current) videoRef.current.currentTime = t;
  };
  const onSeekPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    el.setPointerCapture(e.pointerId);
    const rect = el.getBoundingClientRect();
    seekToClientX(e.clientX, rect);
    const move = (ev: PointerEvent) => seekToClientX(ev.clientX, rect);
    const up = (ev: PointerEvent) => {
      el.releasePointerCapture(e.pointerId);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
  };

  // Touch swipe on hero: left/right = prev/next, double-tap left/right = ±10s
  const touchRef = useRef<{ x: number; y: number; t: number } | null>(null);
  const onHeroTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    touchRef.current = { x: t.clientX, y: t.clientY, t: Date.now() };
  };
  const onHeroTouchEnd = (e: React.TouchEvent) => {
    const start = touchRef.current; if (!start) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    const dt = Date.now() - start.t;
    touchRef.current = null;
    if (dt > 700) return;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy)) {
      if (dx < 0) handleNext(); else handlePrev();
    } else if (Math.abs(dy) > 60 && Math.abs(dy) > Math.abs(dx)) {
      if (dy < 0) skipBy(10); else skipBy(-10);
    }
  };


  const skipBy = (sec: number) => {
    const el = isVideo ? videoRef.current : audioRef.current;
    if (!el) return;
    const t = Math.max(0, Math.min((duration || el.duration || 0), el.currentTime + sec));
    el.currentTime = t;
    setProgress(t);
  };

  const toggleFullscreen = async () => {
    const el = playerStageRef.current;
    if (!el) return;
    try {
      if (!document.fullscreenElement) await el.requestFullscreen();
      else await document.exitFullscreen();
    } catch (err) { console.error(err); }
  };
  useEffect(() => {
    const onFs = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  const downloadTrack = async (t: Track) => {
    try {
      let url = t.src;
      const filename = `${t.song}.${t.kind === "video" ? "mp4" : "mp3"}`;
      if (t.storage_path) {
        const m = await signMediaUrls({ data: { paths: [t.storage_path], ttl: 600, download: filename } });
        if (m[t.storage_path]) url = m[t.storage_path]!;
      }
      const a = document.createElement("a");
      a.href = url; a.download = filename; a.rel = "noopener";
      document.body.appendChild(a); a.click(); a.remove();
    } catch (e) { console.error(e); }
  };

  const downloadCurrent = async () => {
    if (current) await downloadTrack(current);
  };

  // ---- Web Audio Equalizer (works for any output device incl. Bluetooth) ----
  const ensureEqGraph = useCallback((el: HTMLMediaElement | null) => {
    if (!el) return;
    try {
      if (!audioCtxRef.current) {
        const Ctx = (window.AudioContext || (window as any).webkitAudioContext);
        if (!Ctx) return;
        audioCtxRef.current = new Ctx();
        filtersRef.current = EQ_BANDS.map((f, i) => {
          const filter = audioCtxRef.current!.createBiquadFilter();
          filter.type = i === 0 ? "lowshelf" : i === EQ_BANDS.length - 1 ? "highshelf" : "peaking";
          filter.frequency.value = f;
          filter.Q.value = 1.0;
          filter.gain.value = eqGains[i] ?? 0;
          return filter;
        });
        // 8D output stage: last filter -> dry -> dest, and -> HRTF panner -> wet -> dest
        const c = audioCtxRef.current!;
        const panner = c.createPanner();
        panner.panningModel = "HRTF";
        panner.distanceModel = "inverse";
        panner.refDistance = 1;
        panner.positionX.value = 0; panner.positionY.value = 0; panner.positionZ.value = -1;
        const dry = c.createGain(); const wet = c.createGain();
        dry.gain.value = 1; wet.gain.value = 0;
        const convolver = c.createConvolver();
        const roomGain = c.createGain(); roomGain.gain.value = 0;
         const last = filtersRef.current[filtersRef.current.length - 1];
         // DJ stage: EQ -> lowpass -> highpass -> djOut (-> reverb send)
         const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 22000; lp.Q.value = 0.9;
         const hp = c.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 10; hp.Q.value = 0.9;
          const djOut = c.createGain();
          const gate = c.createGain(); gate.gain.value = 1;
          const djConv = c.createConvolver(); djConv.buffer = buildImpulse(c, "hall");
          const djRev = c.createGain(); djRev.gain.value = 0;
          last.connect(lp); lp.connect(hp); hp.connect(gate); gate.connect(djOut);
          djOut.connect(djConv); djConv.connect(djRev); djRev.connect(c.destination);
          djRef.current = { lp, hp, rev: djRev, gate };
         djOut.connect(dry); dry.connect(c.destination);
         djOut.connect(panner); panner.connect(wet); wet.connect(c.destination);
         panner.connect(convolver); convolver.connect(roomGain); roomGain.connect(c.destination);
         spatialRef.current = { panner, dry, wet, convolver, roomGain };
         // Pad bus: glue compressor + limiter so stacked pads never clip or duck the song out
         const padComp = c.createDynamicsCompressor();
         padComp.threshold.value = -14; padComp.knee.value = 8; padComp.ratio.value = 6; padComp.attack.value = 0.003; padComp.release.value = 0.18;
         const padLim = c.createDynamicsCompressor();
         padLim.threshold.value = -2; padLim.knee.value = 0; padLim.ratio.value = 20; padLim.attack.value = 0.001; padLim.release.value = 0.08;
         padComp.connect(padLim); padLim.connect(c.destination);
         padBusRef.current = padComp;
       }
       const ctx = audioCtxRef.current!;
       if (ctx.state === "suspended") ctx.resume();
       if (!sourcesRef.current.has(el)) {
         const src = ctx.createMediaElementSource(el);
         sourcesRef.current.set(el, src);
         // chain: src -> f0 -> f1 ... -> output stage
         let node: AudioNode = src;
         filtersRef.current.forEach((f) => { node.connect(f); node = f; });
       }
     } catch (err) {
       console.warn("EQ setup failed", err);
     }
   }, [eqGains]);
 
   useEffect(() => {
     if (!eqEnabled && !spatialOn && !djActive) return;
     ensureEqGraph(audioRef.current);
     if (isVideo) ensureEqGraph(videoRef.current);
   }, [eqEnabled, spatialOn, djActive, currentId, isVideo, ensureEqGraph]);

   // DJ: apply filter sweep + reverb
   useEffect(() => {
     const d = djRef.current; const ctx = audioCtxRef.current;
     if (!d || !ctx) return;
     const t = ctx.currentTime;
     const lpF = djFilter < 0 ? 22000 * Math.pow(200 / 22000, -djFilter) : 22000;
     const hpF = djFilter > 0 ? 10 * Math.pow(4000 / 10, djFilter) : 10;
     d.lp.frequency.setTargetAtTime(lpF, t, 0.05);
     d.hp.frequency.setTargetAtTime(hpF, t, 0.05);
     d.rev.gain.setTargetAtTime(djReverb * 0.8, t, 0.1);
   }, [djFilter, djReverb, djActive, currentId]);

   // DJ: speed (pitch moves with speed, like a turntable)
   useEffect(() => {
     [audioRef.current, videoRef.current].forEach((el) => {
       if (!el) return;
       (el as any).preservesPitch = djSpeed === 1;
       (el as any).webkitPreservesPitch = djSpeed === 1;
       el.playbackRate = djSpeed;
     });
   }, [djSpeed, currentId, isVideo, playing]);

   useEffect(() => {
     try { localStorage.setItem(DJ_KEY, JSON.stringify({ djFilter, djSpeed, djReverb, djPreset })); } catch {}
   }, [djFilter, djSpeed, djReverb, djPreset]);
   useEffect(() => {
     try {
       const s = JSON.parse(localStorage.getItem(DJ_KEY) || "null");
       if (s) { setDjFilter(s.djFilter ?? 0); setDjSpeed(s.djSpeed ?? 1); setDjReverb(s.djReverb ?? 0); setDjPreset(s.djPreset ?? "clean"); }
     } catch {}
   }, []);

   const applyDjPreset = (k: DjPresetName) => {
     const p = DJ_PRESETS[k];
     setDjPreset(k); setDjSpeed(p.speed); setDjFilter(p.filter); setDjReverb(p.reverb);
     ensureEqGraph(audioRef.current); if (isVideo) ensureEqGraph(videoRef.current);
   };

   const stutterRef = useRef<number | null>(null);
   const stopStutter = () => { if (stutterRef.current) { clearInterval(stutterRef.current); stutterRef.current = null; } };
   const startStutter = (len: number) => {
     const el = isVideo ? videoRef.current : audioRef.current;
     if (!el) return;
     stopStutter();
     const start = el.currentTime;
     stutterRef.current = window.setInterval(() => { el.currentTime = start; }, len * 1000 / djSpeed);
    };

    // DJ Soundboard: synthesized one-shot drops mixed over the song
     const [padVol, setPadVol] = useState(0.7);
     const [padPitch, setPadPitch] = useState(0);
     const [showSampler, setShowSampler] = useState(false);
     const chokeRef = useRef<Record<string, GainNode>>({});
     const [padFlash, setPadFlash] = useState<string | null>(null);
    const fxCtx = () => {
      if (!audioCtxRef.current) {
        const Ctx = (window.AudioContext || (window as any).webkitAudioContext);
        audioCtxRef.current = new Ctx();
      }
      const c = audioCtxRef.current!;
      if (c.state === "suspended") c.resume();
      return c;
    };
    const playPad = (kind: string) => {
      setPadFlash(kind); window.setTimeout(() => setPadFlash((p) => (p === kind ? null : p)), 250);
      if (kind === "brake") {
        const el = isVideo ? videoRef.current : audioRef.current;
        if (!el || el.paused) return;
        (el as any).preservesPitch = false; (el as any).webkitPreservesPitch = false;
        const base = djSpeed; const t0 = performance.now(); const dur = 900;
        const step = () => {
          const k = Math.min(1, (performance.now() - t0) / dur);
          el.playbackRate = Math.max(0.07, base * (1 - k) * (1 - k));
          if (k < 1) requestAnimationFrame(step);
          else { el.pause(); window.setTimeout(() => { el.playbackRate = base; (el as any).preservesPitch = base === 1; el.play().catch(() => {}); }, 450); }
        };
        requestAnimationFrame(step);
        return;
      }
      const elNow = isVideo ? videoRef.current : audioRef.current;
      if (kind === "cut") {
        if (!elNow) return; const v = elNow.muted; elNow.muted = true;
        window.setTimeout(() => { elNow.muted = v; }, 500); return;
      }
      if (kind === "glitch") { startStutter(0.125); window.setTimeout(stopStutter, 700); return; }
      if (kind === "rewind") {
        if (elNow && !elNow.paused) window.setTimeout(() => { elNow.currentTime = Math.max(0, elNow.currentTime - 4); }, 550);
      }
      const c = fxCtx(); const now = c.currentTime;
      const pm = Math.pow(2, padPitch / 12);
      const group = ["riser", "downer", "scratch", "rewind", "siren"].includes(kind) ? "sweep" : kind;
      const prev = chokeRef.current[group];
      if (prev) { try { prev.gain.cancelScheduledValues(now); prev.gain.setTargetAtTime(0, now, 0.02); } catch {} }
      const out = c.createGain(); out.gain.value = padVol; out.connect(c.destination);
      chokeRef.current[group] = out;
      const noise = (len: number) => { const b = c.createBuffer(1, c.sampleRate * len, c.sampleRate); const d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const s = c.createBufferSource(); s.buffer = b; return s; };
      const osc = (type: OscillatorType, f0: number, f1: number, len: number, peak: number) => {
        const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0 * pm, now); o.frequency.exponentialRampToValueAtTime(f1 * pm, now + len);
        const g = c.createGain(); g.gain.setValueAtTime(0.0001, now); g.gain.exponentialRampToValueAtTime(peak, now + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, now + len);
        o.connect(g).connect(out); o.start(now); o.stop(now + len + 0.05);
      };
      if (kind === "siren") {
        const o = c.createOscillator(); o.type = "sawtooth";
        for (let i = 0; i < 6; i++) { o.frequency.setValueAtTime(600 * pm, now + i * 0.3); o.frequency.linearRampToValueAtTime(1300 * pm, now + i * 0.3 + 0.15); o.frequency.linearRampToValueAtTime(600 * pm, now + i * 0.3 + 0.3); }
        const g = c.createGain(); g.gain.setValueAtTime(0.12, now); g.gain.setValueAtTime(0.12, now + 1.7); g.gain.exponentialRampToValueAtTime(0.0001, now + 1.8);
        o.connect(g).connect(out); o.start(now); o.stop(now + 1.85); return;
      }
      if (kind === "boom") {
        osc("sine", 90, 28, 2.2, 1);
        const n = noise(1.5); const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.setValueAtTime(3000, now); lp.frequency.exponentialRampToValueAtTime(80, now + 1.4);
        const g = c.createGain(); g.gain.setValueAtTime(0.9, now); g.gain.exponentialRampToValueAtTime(0.0001, now + 1.5);
        n.connect(lp).connect(g).connect(out); n.start(now); return;
      }
      if (kind === "riser" || kind === "downer") {
        const up = kind === "riser"; const len = up ? 3 : 2;
        const n = noise(len); const bp = c.createBiquadFilter(); bp.type = "bandpass"; bp.Q.value = 3;
        bp.frequency.setValueAtTime((up ? 300 : 6000) * pm, now); bp.frequency.exponentialRampToValueAtTime((up ? 8000 : 150) * pm, now + len);
        const g = c.createGain(); g.gain.setValueAtTime(up ? 0.02 : 0.6, now); g.gain.exponentialRampToValueAtTime(up ? 0.6 : 0.001, now + len);
        n.connect(bp).connect(g).connect(out); n.start(now);
        osc("sawtooth", up ? 110 : 880, up ? 880 : 55, len, 0.06); return;
      }
      if (kind === "rewind") {
        const n = noise(0.6); const bp = c.createBiquadFilter(); bp.type = "bandpass"; bp.Q.value = 6;
        bp.frequency.setValueAtTime(3000 * pm, now); bp.frequency.exponentialRampToValueAtTime(200, now + 0.55);
        const g = c.createGain(); g.gain.setValueAtTime(0.7, now); g.gain.exponentialRampToValueAtTime(0.0001, now + 0.6);
        n.connect(bp).connect(g).connect(out); n.start(now); return;
      }
      if (kind === "cheer") {
        const n = noise(3); const bp = c.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 1500 * pm; bp.Q.value = 0.6;
        const g = c.createGain(); g.gain.setValueAtTime(0.0001, now); g.gain.exponentialRampToValueAtTime(0.35, now + 0.4); g.gain.setValueAtTime(0.35, now + 2); g.gain.exponentialRampToValueAtTime(0.0001, now + 3);
        const lfo = c.createOscillator(); lfo.frequency.value = 7; const lg = c.createGain(); lg.gain.value = 0.12; lfo.connect(lg).connect(g.gain);
        n.connect(bp).connect(g).connect(out); n.start(now); lfo.start(now); lfo.stop(now + 3); return;
      }
      if (kind === "rim") {
        osc("triangle", 1700, 800, 0.08, 0.6);
        const n = noise(0.06); const hp = c.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 2000;
        const g = c.createGain(); g.gain.setValueAtTime(0.5, now); g.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);
        n.connect(hp).connect(g).connect(out); n.start(now); return;
      }
      const env = (g: GainNode, peak: number, a: number, d: number) => {
        g.gain.setValueAtTime(0.0001, now); g.gain.exponentialRampToValueAtTime(peak, now + a); g.gain.exponentialRampToValueAtTime(0.0001, now + a + d);
      };
      if (kind === "horn") {
        [0, 0.28, 0.56, 0.84].forEach((off, i) => {
          const long = i === 3;
          [466, 470, 233].forEach((f) => {
            const o = c.createOscillator(); o.type = "sawtooth"; o.frequency.value = f;
            const g = c.createGain(); const st = now + off; const len = long ? 0.9 : 0.22;
            g.gain.setValueAtTime(0.0001, st); g.gain.exponentialRampToValueAtTime(0.18, st + 0.02); g.gain.setValueAtTime(0.18, st + len - 0.05); g.gain.exponentialRampToValueAtTime(0.0001, st + len);
            const bp = c.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 1400; bp.Q.value = 0.7;
            o.connect(bp).connect(g).connect(out); o.start(st); o.stop(st + len + 0.05);
          });
        });
      } else if (kind === "sub") {
        const o = c.createOscillator(); o.type = "sine";
        o.frequency.setValueAtTime(120, now); o.frequency.exponentialRampToValueAtTime(35, now + 1.4);
        const g = c.createGain(); env(g, 1, 0.01, 1.6);
        o.connect(g).connect(out); o.start(now); o.stop(now + 1.7);
      } else if (kind === "laser") {
        const o = c.createOscillator(); o.type = "square";
        o.frequency.setValueAtTime(300, now); o.frequency.exponentialRampToValueAtTime(3200, now + 1.2);
        const lfo = c.createOscillator(); lfo.frequency.value = 9; const lg = c.createGain(); lg.gain.value = 120;
        lfo.connect(lg).connect(o.frequency);
        const g = c.createGain(); env(g, 0.15, 0.05, 1.25);
        o.connect(g).connect(out); o.start(now); lfo.start(now); o.stop(now + 1.4); lfo.stop(now + 1.4);
      } else if (kind === "scratch") {
        const len = 0.6; const buf = c.createBuffer(1, c.sampleRate * len, c.sampleRate); const d = buf.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        const src = c.createBufferSource(); src.buffer = buf;
        const bp = c.createBiquadFilter(); bp.type = "bandpass"; bp.Q.value = 4;
        [[0, 400], [0.12, 2200], [0.24, 500], [0.36, 2600], [0.5, 300]].forEach(([t, f]) => bp.frequency.linearRampToValueAtTime(f, now + t));
        const g = c.createGain(); g.gain.setValueAtTime(0.6, now); g.gain.exponentialRampToValueAtTime(0.0001, now + len);
        src.connect(bp).connect(g).connect(out); src.start(now);
      }
    };

  const playPadRef = useRef(playPad); playPadRef.current = playPad;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!showSampler || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      const pad = SAMPLER_PADS.find((p) => p[1] === e.key.toLowerCase());
      if (pad) { e.preventDefault(); e.stopPropagation(); playPadRef.current(pad[0]); }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [showSampler]);

  // 8D orbit / manual: crossfade dry/wet and position the HRTF panner
  useEffect(() => {
    try { localStorage.setItem("dovid-8d-v1", JSON.stringify({ on: spatialOn, period: spatialPeriod, dir: spatialDir, mode: spatialMode, distance: spatialDistance, room: spatialRoom, roomMix: spatialRoomMix, manual: manualPos })); } catch {}
    const s = spatialRef.current; const ctx = audioCtxRef.current;
    if (s && ctx) {
      const t = ctx.currentTime;
      s.dry.gain.setTargetAtTime(spatialOn ? 0 : 1, t, 0.08);
      s.wet.gain.setTargetAtTime(spatialOn ? 1.15 : 0, t, 0.08);
      s.roomGain.gain.setTargetAtTime(spatialOn && spatialRoom !== "none" ? spatialRoomMix * 1.4 : 0, t, 0.1);
    }
    const setPos = (theta: number, rFrac: number) => {
      const sp = spatialRef.current; const c = audioCtxRef.current;
      if (sp && c) {
        const r = Math.max(0.3, spatialDistance * rFrac);
        sp.panner.positionX.setTargetAtTime(r * Math.sin(theta), c.currentTime, 0.03);
        sp.panner.positionZ.setTargetAtTime(-r * Math.cos(theta), c.currentTime, 0.03);
      }
    };
    if (spatialMode === "manual") {
      setPos(manualPos.angle, manualPos.radius);
      setSpatialAngle(manualPos.angle);
      return;
    }
    if (!spatialOn) { setSpatialAngle(0); return; }
    let raf = 0; const start = performance.now();
    const tick = (now: number) => {
      const theta = (((now - start) / 1000) / spatialPeriod) * Math.PI * 2 * spatialDir;
      setPos(theta, 1);
      setSpatialAngle(theta);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [spatialOn, spatialPeriod, spatialDir, currentId, spatialMode, manualPos, spatialDistance, spatialRoom, spatialRoomMix]);

  // Rebuild room impulse response when room changes
  useEffect(() => {
    const s = spatialRef.current; const ctx = audioCtxRef.current;
    if (!s || !ctx || spatialRoom === "none") return;
    s.convolver.buffer = buildImpulse(ctx, spatialRoom);
  }, [spatialRoom, spatialOn, currentId]);

  useEffect(() => {
    filtersRef.current.forEach((f, i) => {
      if (f) f.gain.value = eqEnabled ? (eqGains[i] ?? 0) : 0;
    });
  }, [eqGains, eqEnabled]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement).tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || (e.target as HTMLElement).isContentEditable) return;
      if (editing) return;
      if (e.code === "Space") { e.preventDefault(); setPlaying((p) => !p); }
      else if (e.code === "ArrowRight" && e.shiftKey) handleNext();
      else if (e.code === "ArrowLeft" && e.shiftKey) handlePrev();
      else if (e.code === "ArrowRight") skipBy(10);
      else if (e.code === "ArrowLeft") skipBy(-10);
      else if (e.key === "m") setMuted((m) => !m);
      else if (e.key === "f") toggleFullscreen();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentId, tracks, shuffle, progress, isVideo, duration, editing]);

  const signOut = async () => {
    await supabase.auth.signOut();
    navigate({ to: "/auth" });
  };

  const navItems: { key: "library" | "favorites" | "recent" | "trending" | "artists" | "public-videos" | "public-songs"; icon: typeof Heart; label: string; count?: number; fresh?: number }[] = [
    { key: "library", icon: Music2, label: "Library", count: tracks.length },
    { key: "favorites", icon: Heart, label: "Favorites", count: tracks.filter((t) => t.liked).length },
    { key: "recent", icon: Clock, label: "Recently Played", count: recent.length },
    { key: "trending", icon: Flame, label: "Trending", count: tracks.length },
    { key: "artists", icon: UserIcon, label: "Artists", count: artistGroups.length },
    { key: "public-videos", icon: Video, label: "Public Videos", fresh: view.type === "public-videos" ? 0 : newCounts.video },
    { key: "public-songs", icon: Globe2, label: "Public Songs", fresh: view.type === "public-songs" ? 0 : newCounts.audio },
  ];

  const isPublicView = view.type === "public-videos" || view.type === "public-songs";
  const progressPct = duration ? (progress / duration) * 100 : 0;
  const headerTitle =
    view.type === "library" ? "Your Library" :
    view.type === "favorites" ? "Favorites" :
    view.type === "recent" ? "Recently Played" :
    view.type === "trending" ? "Trending Now" :
    view.type === "artists" ? "Artists" :
    view.type === "public-videos" ? "Public Videos" :
    view.type === "public-songs" ? "Public Songs" :
    view.type === "artist" ? view.name :
    activePlaylist?.name ?? "Playlist";

  const dupeCount = useMemo(() => findDuplicateGroups(tracks).length, [tracks]);

  return (
    <div className="relative flex h-screen w-full overflow-hidden" onClick={() => setAddToMenu(null)}>
      <div aria-hidden className="pointer-events-none absolute inset-0 opacity-40 transition-all duration-1000"
        style={{ backgroundImage: `url(${display.cover})`, backgroundSize: "cover", backgroundPosition: "center", filter: "blur(120px) saturate(1.4)" }} />
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-background/70" />

      {/* Sidebar */}
      <aside className={`relative z-10 hidden w-[280px] shrink-0 flex-col overflow-y-auto border-r border-border bg-panel/60 p-5 backdrop-blur-xl ${sidebarOpen ? "md:flex" : ""}`}>
        <div className="mb-6 flex items-center gap-2">
          <div className="shadow-aurora relative h-10 w-10 shrink-0 rounded-lg">
            <img src={lchaimLogo} alt="L'CHAIM BEATS logo" width={40} height={40} className="h-10 w-10 rounded-lg object-cover" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="font-display text-aurora whitespace-nowrap text-lg leading-none">L'CHAIM BEATS</div>
            <div className="mt-1 whitespace-nowrap text-[8px] tracking-wider text-muted-foreground">SIMCHA • BASS • SOUL</div>
          </div>
          <TooltipProvider delayDuration={250}>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="outline" size="icon" onClick={() => setSidebarOpen(false)} aria-label="Collapse sidebar" aria-expanded={sidebarOpen}
                  className="h-9 w-9 shrink-0 rounded-lg border-border bg-secondary/40 text-muted-foreground backdrop-blur-md hover:border-ring/50 hover:bg-secondary hover:text-foreground">
                  <PanelLeftClose />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom">Collapse sidebar</TooltipContent>
            </Tooltip>
          </TooltipProvider>
        </div>

        {user && (
          <div className="mb-5 flex items-center gap-3 rounded-2xl border border-border bg-secondary/40 p-3">
            {user.avatar ? (
              <img src={user.avatar} alt={user.name} className="h-9 w-9 rounded-full object-cover ring-1 ring-[var(--aurora-2)]/30" referrerPolicy="no-referrer" />
            ) : (
              <div className="bg-aurora flex h-9 w-9 items-center justify-center rounded-full text-xs font-bold text-primary-foreground">
                {user.name.charAt(0).toUpperCase()}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="truncate text-xs font-bold">{user.name}</div>
              <div className="truncate text-[10px] text-muted-foreground">{user.email}</div>
            </div>
            {roles.admin && (
              <button onClick={() => setShowAdmin(true)} title="Members" data-testid="admin-btn" className="rounded-lg p-1.5 text-muted-foreground transition hover:bg-secondary hover:text-[var(--aurora-1)]">
                <Shield className="h-3.5 w-3.5" />
              </button>
            )}
            <button onClick={signOut} title="Sign out" className="rounded-lg p-1.5 text-muted-foreground transition hover:bg-secondary hover:text-[var(--aurora-1)]">
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        <label className={`bg-aurora shadow-aurora group mb-6 flex cursor-pointer items-center justify-center gap-2 rounded-2xl p-4 font-bold text-primary-foreground transition hover:brightness-110 ${uploading ? "opacity-60" : ""}`}>
          <Upload className="h-4 w-4 transition group-hover:-translate-y-0.5" />
          <span className="text-sm tracking-wide">{uploading ? "UPLOADING…" : "UPLOAD MUSIC / VIDEO"}</span>
          <input ref={fileRef} type="file" multiple accept="audio/*,video/*" className="hidden" onChange={handleUpload} disabled={uploading} />
        </label>

        <div className="mb-6 -mt-4 rounded-2xl border border-border bg-secondary/40 p-3">
          {canPublish && (<>
          <div className="mb-2 text-[10px] font-semibold tracking-[0.2em] text-muted-foreground">NEW UPLOADS ARE</div>
          <div className="flex gap-2">
            <button onClick={() => setUploadPublic(false)}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl border px-2 py-2 text-[11px] font-bold transition ${
                !uploadPublic ? "border-[var(--aurora-2)] bg-[var(--aurora-2)]/10 text-[var(--aurora-2)]" : "border-border text-muted-foreground hover:text-foreground"
              }`}>
              <Lock className="h-3.5 w-3.5" /> Private
            </button>
            <button onClick={() => setUploadPublic(true)}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl border px-2 py-2 text-[11px] font-bold transition ${
                uploadPublic ? "border-[var(--aurora-1)] bg-[var(--aurora-1)]/10 text-[var(--aurora-1)]" : "border-border text-muted-foreground hover:text-foreground"
              }`}>
              <Globe2 className="h-3.5 w-3.5" /> Public
            </button>
          </div>
          </>)}
          <input value={uploadGenre} onChange={(e) => setUploadGenre(e.target.value)}
            placeholder="Category / genre (optional)"
            className="mt-2 w-full rounded-xl border border-border bg-background/60 px-3 py-2 text-[11px] placeholder:text-muted-foreground focus:border-[var(--aurora-2)]/50 focus:outline-none" />
          <div className="mt-2 text-[10px] leading-relaxed text-muted-foreground">
            {!canPublish ? "Your uploads stay private — only you can see them." : uploadPublic ? "Public uploads appear in Public Videos / Public Songs for everyone." : "Private uploads stay visible only to you."}
          </div>
        </div>

        <div className="mb-2 px-2 text-[10px] font-semibold tracking-[0.25em] text-muted-foreground">BROWSE</div>
        <nav className="flex flex-col gap-1.5">
          {navItems.map(({ key, icon: Icon, label, count, fresh }) => {
            const active = view.type === key;
            return (
              <button key={key} onClick={() => setView({ type: key } as View)}
                className={["group flex items-center gap-3 rounded-xl px-4 py-3 text-left text-sm font-semibold transition-all",
                  active ? "bg-gradient-to-r from-[var(--aurora-2)]/15 to-transparent text-[var(--aurora-2)] shadow-[inset_2px_0_0_var(--aurora-2)]"
                         : "text-muted-foreground hover:bg-secondary/60 hover:text-foreground"].join(" ")}>
                <Icon className={`h-4 w-4 ${active ? "" : "group-hover:text-[var(--aurora-2)]"}`} />
                <span className="flex-1">{label}</span>
                {count != null && <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] text-muted-foreground">{count}</span>}
                {!!fresh && (
                  <span data-testid={`new-count-${key}`} title={`${fresh} new since you last looked`}
                    className="bg-aurora shadow-aurora animate-pulse rounded-full px-2 py-0.5 text-[10px] font-bold text-primary-foreground">
                    +{fresh > 99 ? "99" : fresh}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="mb-2 mt-8 flex items-center justify-between px-2 text-[10px] font-semibold tracking-[0.25em] text-muted-foreground">
          <span>PLAYLISTS</span>
          <button onClick={createPlaylist} className="rounded-full p-1 text-foreground hover:bg-secondary" title="New playlist">
            <Plus className="h-3.5 w-3.5" />
          </button>
        </div>
        <div className="flex flex-col gap-1">
          {playlists.length === 0 && (
            <button onClick={createPlaylist} className="rounded-xl border border-dashed border-border px-4 py-3 text-left text-xs text-muted-foreground hover:border-[var(--aurora-2)]/40 hover:text-[var(--aurora-2)]">
              + Create your first playlist
            </button>
          )}
          {playlists.map((p) => {
            const active = view.type === "playlist" && view.id === p.id;
            return (
              <div key={p.id} className="group flex items-center gap-1">
                <button onClick={() => setView({ type: "playlist", id: p.id })}
                  className={["flex flex-1 items-center gap-3 rounded-xl px-4 py-2.5 text-left text-sm font-semibold transition-all",
                    active ? "bg-gradient-to-r from-[var(--aurora-2)]/15 to-transparent text-[var(--aurora-2)]"
                           : "text-muted-foreground hover:bg-secondary/60 hover:text-foreground"].join(" ")}>
                  <ListMusic className="h-4 w-4" />
                  <span className="flex-1 truncate">{p.name}</span>
                  <span className="text-[10px] text-muted-foreground">{p.trackIds.length}</span>
                </button>
                <button onClick={() => deletePlaylist(p.id)} className="rounded-md p-1.5 text-muted-foreground opacity-0 transition hover:bg-secondary hover:text-[var(--aurora-1)] group-hover:opacity-100" title="Delete playlist">
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })}
        </div>

        {artistGroups.length > 0 && (
          <>
            <div className="mb-2 mt-8 px-2 text-[10px] font-semibold tracking-[0.25em] text-muted-foreground">ARTISTS</div>
            <div className="flex flex-col gap-1">
              {artistGroups.map(([name, count]) => {
                const active = view.type === "artist" && view.name === name;
                return (
                  <button key={name} onClick={() => setView({ type: "artist", name })}
                    className={["flex items-center gap-3 rounded-xl px-4 py-2 text-left text-sm font-semibold transition-all",
                      active ? "bg-gradient-to-r from-[var(--aurora-1)]/15 to-transparent text-[var(--aurora-1)]"
                             : "text-muted-foreground hover:bg-secondary/60 hover:text-foreground"].join(" ")}>
                    <UserIcon className="h-4 w-4" />
                    <span className="flex-1 truncate">{name}</span>
                    <span className="text-[10px] text-muted-foreground">{count}</span>
                  </button>
                );
              })}
            </div>
          </>
        )}

        <div className="mt-auto pt-6 text-[10px] leading-relaxed text-muted-foreground">
          <div className="font-semibold tracking-widest text-foreground/70">SHORTCUTS</div>
          <div className="mt-2 grid grid-cols-2 gap-1">
            <span>Space</span><span className="text-right">Play</span>
            <span>← →</span><span className="text-right">Skip</span>
            <span>M</span><span className="text-right">Mute</span>
          </div>
        </div>
      </aside>

      {/* Main */}
      <main className="relative z-10 flex flex-1 flex-col overflow-hidden">
        <header className="flex h-20 shrink-0 items-center gap-3 border-b border-border bg-panel/40 px-5 backdrop-blur-xl md:gap-5 md:px-8">
          {!sidebarOpen && (
            <TooltipProvider delayDuration={250}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="outline" size="icon" onClick={() => setSidebarOpen(true)} aria-label="Open sidebar" aria-expanded={sidebarOpen}
                    className="hidden h-9 w-9 shrink-0 rounded-lg border-border bg-secondary/40 text-muted-foreground backdrop-blur-md hover:border-ring/50 hover:bg-secondary hover:text-foreground md:inline-flex">
                    <PanelLeftOpen />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="bottom">Open sidebar</TooltipContent>
              </Tooltip>
            </TooltipProvider>
          )}
          <div className="relative flex-1 max-w-xl">
            <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search songs, artists, albums…"
              className="w-full rounded-full border border-border bg-secondary/60 py-3 pl-11 pr-4 text-sm text-foreground placeholder:text-muted-foreground transition focus:border-[var(--aurora-2)]/50 focus:bg-secondary focus:outline-none focus:ring-4 focus:ring-[var(--aurora-2)]/10" />
          </div>
          <button onClick={() => setShowQueue((s) => !s)} className="hidden items-center gap-2 rounded-full border border-border bg-secondary/60 px-4 py-2.5 text-xs font-semibold transition hover:border-[var(--aurora-2)]/40 hover:text-[var(--aurora-2)] md:flex">
            <ListMusic className="h-4 w-4" /> Queue
          </button>
          {user && (
            <button onClick={signOut} className="md:hidden rounded-full border border-border bg-secondary/60 p-2.5" title="Sign out">
              <LogOut className="h-4 w-4" />
            </button>
          )}
        </header>

        <section className="flex-1 overflow-y-auto px-5 pb-8 pt-6 md:px-8">
          <div className="relative mb-6 overflow-hidden rounded-2xl border border-foreground/10 bg-card/40 p-4 shadow-[inset_0_1px_0_0_color-mix(in_oklab,var(--foreground)_6%,transparent)] backdrop-blur-xl md:p-6">
            {current && <div className="absolute inset-0 opacity-20" style={{ backgroundImage: `url(${display.cover})`, backgroundSize: "cover", backgroundPosition: "center", filter: "blur(80px) saturate(1.3)" }} aria-hidden />}
            <div className="absolute inset-0 bg-gradient-to-r from-background/95 via-background/70 to-background/40" aria-hidden />
            <div className="relative flex flex-col items-start gap-4 md:gap-5 md:flex-row md:items-center">
              <div ref={playerStageRef} onTouchStart={onHeroTouchStart} onTouchEnd={onHeroTouchEnd}
                className={`relative select-none ${isFullscreen ? "flex h-screen w-screen items-center justify-center bg-black" : ""}`}>
                {isVideo && current?.src ? (
                  <div className={isFullscreen
                      ? "group/vid relative h-full w-full"
                      : "group/vid relative aspect-video w-[min(92vw,420px)] overflow-hidden rounded-xl shadow-2xl ring-1 ring-[var(--aurora-2)]/30 md:w-[360px] lg:w-[440px]"}
                    onClick={(e) => { if ((e.target as HTMLElement).tagName === "VIDEO") setPlaying((p) => !p); }}>
                    <video ref={videoRef} src={current.src} playsInline crossOrigin="anonymous"
                      onTimeUpdate={(e) => setProgress(e.currentTarget.currentTime)}
                      onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
                      onEnded={handleEnded}
                      className={isFullscreen ? "h-full w-full object-contain" : "h-full w-full object-cover"} />
                    {/* YouTube-style hover overlay */}
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/20 opacity-0 transition-opacity duration-300 group-hover/vid:opacity-100" />
                    <button onClick={(e) => { e.stopPropagation(); setPlaying((p) => !p); }}
                      className="absolute left-1/2 top-1/2 flex h-16 w-16 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-black/60 text-white opacity-0 backdrop-blur-md transition-all duration-300 hover:scale-110 hover:bg-black/80 group-hover/vid:opacity-100 md:h-20 md:w-20"
                      title={playing ? "Pause" : "Play"}>
                      {playing ? <Pause className="h-7 w-7 md:h-9 md:w-9" /> : <Play className="ml-1 h-7 w-7 md:ml-1.5 md:h-9 md:w-9" />}
                    </button>
                    <div className="absolute inset-x-0 bottom-0 px-3 pb-3 opacity-0 transition-opacity duration-300 group-hover/vid:opacity-100">
                      <div className="mb-1 flex items-center justify-between text-[11px] tabular-nums text-white/90">
                        <span>{fmt(progress)}</span>
                        <span>{fmt(duration || 0)}</span>
                      </div>
                      <div onPointerDown={onSeekPointerDown} onClick={(e) => e.stopPropagation()}
                        className="group/bar relative h-1 cursor-pointer touch-none rounded-full bg-white/25 transition-[height] hover:h-1.5">
                        <div className="bg-aurora pointer-events-none absolute inset-y-0 left-0 rounded-full" style={{ width: `${progressPct}%` }} />
                        <div className="pointer-events-none absolute -top-1.5 h-4 w-4 -translate-x-1/2 rounded-full bg-white shadow-lg opacity-0 transition group-hover/bar:opacity-100" style={{ left: `${progressPct}%` }} />
                      </div>
                    </div>
                  </div>
                ) : (
                  <img src={trackArtwork(display.cover)} alt={display.song}
                    onError={(e) => { e.currentTarget.onerror = null; e.currentTarget.src = lchaimLogo; }}
                    className={isFullscreen
                      ? "max-h-full max-w-full object-contain"
                      : `h-24 w-24 rounded-xl object-cover shadow-2xl ring-1 ring-[var(--aurora-2)]/30 md:h-28 md:w-28 ${playing ? "animate-float-cover" : ""}`} />
                )}
                {playing && !isFullscreen && <div className="absolute -inset-2 -z-10 rounded-3xl bg-[var(--aurora-2)]/30 blur-2xl" aria-hidden />}
                {current && (
                  <button onClick={toggleFullscreen}
                    className="absolute right-2 top-2 rounded-full bg-black/60 p-2 text-white backdrop-blur transition hover:bg-black/80"
                    title={isFullscreen ? "Exit fullscreen (F)" : "Fullscreen (F)"}>
                    {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
                  </button>
                )}
              </div>

              <div className="flex-1">
                <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-foreground/10 px-2.5 py-0.5 text-[10px] font-semibold tracking-[0.25em] text-muted-foreground">
                  <span className={`inline-block h-1.5 w-1.5 rounded-full ${playing ? "animate-pulse bg-[var(--aurora-2)]" : "bg-muted-foreground/50"}`} />
                  {current ? "NOW PLAYING" : "READY"}
                </div>
                <h1 className="font-display line-clamp-2 text-2xl font-semibold leading-tight tracking-tight md:text-4xl">{current ? display.song : "Ready to play"}</h1>
                <p className="mt-1.5 text-sm text-muted-foreground">
                  {current ? <>{display.artist}{display.album ? <> <span className="text-foreground/25">·</span> {display.album}</> : null}</> : "Pick a song below or try a Mood Mix"}
                </p>
                {current && <LiveLyricLine trackId={current.id} time={progress} reloadKey={showLyrics} onOpen={() => setShowLyrics(true)} />}
                <div className="mt-3 flex items-center gap-3">
                  <button onClick={() => setPlaying((p) => !p)} className="bg-aurora shadow-aurora flex items-center gap-2 rounded-full px-6 py-2.5 text-sm font-bold text-primary-foreground transition hover:brightness-110">
                    {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                    {playing ? "Pause" : "Play"}
                  </button>
                  {current && (
                    <>
                      <button onClick={() => toggleLike(current.id)} className="rounded-full border border-border bg-secondary/60 p-2.5 transition hover:border-[var(--aurora-2)]/40" title="Favorite">
                        <Heart className={`h-4 w-4 ${display.liked ? "fill-[var(--aurora-1)] text-[var(--aurora-1)]" : ""}`} />
                      </button>
                      <button onClick={downloadCurrent} className="rounded-full border border-border bg-secondary/60 p-2.5 transition hover:border-[var(--aurora-2)]/40" title="Download">
                        <Download className="h-4 w-4" />
                      </button>
                      <button onClick={() => setShowEq((s) => !s)} className={`rounded-full border bg-secondary/60 p-2.5 transition ${showEq ? "border-[var(--aurora-2)] text-[var(--aurora-2)]" : "border-border hover:border-[var(--aurora-2)]/40"}`} title="Equalizer">
                        <Sliders className="h-4 w-4" />
                      </button>
                    </>
                  )}
                </div>
              </div>
              <div className="hidden h-16 items-center gap-[3px] opacity-80 md:flex">
                {Array.from({ length: 24 }).map((_, i) => (
                  <span key={i} className="w-[3px] rounded-full bg-foreground/40"
                    style={{
                      height: playing ? `${20 + Math.abs(Math.sin((i + 1) * 0.55) * 70)}%` : "6%",
                      animation: playing ? `eq-${i % 4} ${0.6 + (i % 5) * 0.15}s ease-in-out infinite alternate` : "none",
                    }} />
                ))}
              </div>
            </div>
          </div>

          {showDupes && <DuplicatesDialog tracks={tracks} onClose={() => setShowDupes(false)} onDelete={deleteMany} />}
          <MoodPlaylistDialog open={showMood} onClose={() => setShowMood(false)} onCreate={createAiPlaylist} tracks={tracks} />
          <UploadPanel
            items={upload.items}
            onCancel={upload.cancel}
            onCancelAll={upload.cancelAll}
            onResolveDuplicate={upload.resolveDuplicate}
            onClearFinished={upload.clearFinished}
          />

          <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="font-display text-3xl md:text-4xl">{headerTitle}</h2>
              <p className="mt-1 text-xs text-muted-foreground">{isPublicView ? "Shared by the DoMusic community" : `${filtered.length} tracks`}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {!isPublicView && (
                <button data-testid="mood-mix-btn" onClick={() => setShowMood(true)}
                  className="flex items-center gap-2 rounded-full border border-[var(--aurora-2)]/50 bg-[var(--aurora-2)]/10 px-4 py-2 text-xs font-semibold text-[var(--aurora-2)] transition hover:bg-[var(--aurora-2)]/20">
                  <Sparkles className="h-3.5 w-3.5" /> Mood Mix
                </button>
              )}
              {view.type !== "artists" && !isPublicView && (
                <button
                  onClick={() => { setSelectMode((s) => !s); setSelected([]); setBulkMenu(false); }}
                  className={`flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-semibold transition ${
                    selectMode ? "border-[var(--aurora-2)] bg-[var(--aurora-2)]/10 text-[var(--aurora-2)]" : "border-border bg-secondary/60 hover:border-[var(--aurora-2)]/40"
                  }`}>
                  <CheckSquare className="h-3.5 w-3.5" /> {selectMode ? "Done" : "Select"}
                </button>
              )}
              {view.type === "library" && (
                <button onClick={createPlaylist} className="flex items-center gap-2 rounded-full border border-border bg-secondary/60 px-4 py-2 text-xs font-semibold hover:border-[var(--aurora-2)]/40 hover:text-[var(--aurora-2)]">
                  <Plus className="h-3.5 w-3.5" /> New Playlist
                </button>
              )}
            </div>
          </div>

          {selectMode && view.type !== "artists" && !isPublicView && (
            <div className="sticky top-0 z-30 mb-5 flex flex-wrap items-center gap-2 rounded-2xl border border-[var(--aurora-2)]/30 bg-panel/90 px-4 py-3 backdrop-blur-xl">
              <span className="text-xs font-bold">{selected.length} selected</span>
              <button onClick={() => setSelected(filtered.map((t) => t.id))} className="flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-[11px] font-semibold hover:text-[var(--aurora-2)]">
                <CheckCheck className="h-3.5 w-3.5" /> Select all
              </button>
              <button onClick={() => setSelected([])} className="rounded-full border border-border px-3 py-1.5 text-[11px] font-semibold text-muted-foreground hover:text-foreground">
                Clear
              </button>
              <div className="relative">
                <button onClick={() => setBulkMenu((b) => !b)} disabled={selected.length === 0}
                  className="bg-aurora flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[11px] font-bold text-primary-foreground disabled:opacity-40">
                  <ListPlus className="h-3.5 w-3.5" /> Add to playlist
                </button>
                {bulkMenu && (
                  <div className="absolute left-0 top-10 z-40 w-56 overflow-hidden rounded-xl border border-border bg-panel/95 shadow-2xl backdrop-blur-xl">
                    <div className="border-b border-border px-3 py-2 text-[10px] font-bold tracking-widest text-muted-foreground">
                      ADD {selected.length} TRACK{selected.length !== 1 ? "S" : ""} TO
                    </div>
                    <div className="max-h-56 overflow-y-auto">
                      {playlists.length === 0 && <div className="px-3 py-3 text-xs text-muted-foreground">No playlists yet.</div>}
                      {playlists.map((p) => (
                        <button key={p.id} onClick={() => addManyToPlaylist(p.id, selected)}
                          className="flex w-full items-center justify-between px-3 py-2 text-left text-xs hover:bg-secondary">
                          <span className="truncate">{p.name}</span>
                          <span className="text-[10px] text-muted-foreground">{p.trackIds.length}</span>
                        </button>
                      ))}
                    </div>
                    <button onClick={() => { setBulkMenu(false); createPlaylist(); }} className="flex w-full items-center gap-2 border-t border-border px-3 py-2 text-left text-xs text-[var(--aurora-2)] hover:bg-secondary">
                      <Plus className="h-3 w-3" /> New playlist
                    </button>
                  </div>
                )}
              </div>
              <div className="relative">
                <button data-testid="bulk-artist" onClick={() => setBulkArtist((v) => (v === null ? "" : null))} disabled={selected.length === 0}
                  className="flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-[11px] font-semibold hover:text-[var(--aurora-2)] disabled:opacity-40">
                  <Mic2 className="h-3.5 w-3.5" /> Set artist
                </button>
                {bulkArtist !== null && (
                  <form onSubmit={async (e) => {
                      e.preventDefault();
                      const name = bulkArtist.trim();
                      if (!name) return;
                      const n = selected.length;
                      await assignTracksToArtist(selected, name);
                      setBulkArtist(null);
                      toast.success(`${n} ${n === 1 ? "song" : "songs"} set to ${name}`);
                    }}
                    className="absolute left-0 top-10 z-40 w-64 space-y-2 rounded-xl border border-border bg-panel/95 p-3 shadow-2xl backdrop-blur-xl">
                    <div className="text-[10px] font-bold tracking-widest text-muted-foreground">SET ARTIST FOR {selected.length} SONG{selected.length !== 1 ? "S" : ""}</div>
                    <input autoFocus list="bulk-artist-names" value={bulkArtist} onChange={(e) => setBulkArtist(e.target.value)} placeholder="Pick or type an artist"
                      aria-label="Artist name" className="w-full rounded-lg border border-border bg-background/60 px-3 py-2 text-xs outline-hidden focus:border-[var(--aurora-2)]" />
                    <datalist id="bulk-artist-names">
                      {[...new Set(tracks.flatMap((t) => splitArtists(t.artist)))].filter((a) => !/^(your upload|music video|unknown)$/i.test(a)).sort().map((a) => <option key={a} value={a} />)}
                    </datalist>
                    <div className="flex justify-end gap-2">
                      <button type="button" onClick={() => setBulkArtist(null)} className="rounded-full px-3 py-1.5 text-[11px] text-muted-foreground hover:text-foreground">Cancel</button>
                      <button type="submit" disabled={!bulkArtist.trim()} className="bg-aurora rounded-full px-3.5 py-1.5 text-[11px] font-bold text-primary-foreground disabled:opacity-40">Save</button>
                    </div>
                  </form>
                )}
              </div>
              <button onClick={() => downloadTracks(selected)} disabled={selected.length === 0}
                className="flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-[11px] font-semibold hover:text-[var(--aurora-2)] disabled:opacity-40">
                <Download className="h-3.5 w-3.5" /> Download
              </button>
              {view.type === "playlist" ? (
                <button onClick={() => { selected.forEach((id) => removeFromPlaylist((view as any).id, id)); setSelected([]); }} disabled={selected.length === 0}
                  className="flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-[11px] font-semibold hover:text-[var(--aurora-1)] disabled:opacity-40">
                  <X className="h-3.5 w-3.5" /> Remove
                </button>
              ) : (
                <button onClick={() => deleteMany(selected)} disabled={selected.length === 0}
                  className="flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-[11px] font-semibold hover:text-[var(--aurora-1)] disabled:opacity-40">
                  <Trash2 className="h-3.5 w-3.5" /> Delete
                </button>
              )}
            </div>
          )}


          <input ref={artistAvatarFileRef} type="file" accept="image/*" className="hidden" onChange={handleArtistAvatarFile} />

          {view.type === "artist" && (
            <div className="mb-6 flex items-center gap-4 rounded-2xl border border-border bg-card/60 p-4 backdrop-blur">
              <div className="relative">
                {artistAvatars[view.name] ? (
                  <img src={artistAvatars[view.name]} alt={view.name} className="h-20 w-20 rounded-full object-cover ring-2 ring-[var(--aurora-2)]/40" />
                ) : (
                  <div className="bg-aurora flex h-20 w-20 items-center justify-center rounded-full text-2xl font-bold text-primary-foreground">
                    {view.name.charAt(0).toUpperCase()}
                  </div>
                )}
                <button onClick={() => triggerArtistAvatarUpload(view.name)}
                  className="absolute -bottom-1 -right-1 rounded-full bg-[var(--aurora-2)] p-1.5 text-primary-foreground shadow-lg transition hover:scale-110"
                  title="Change artist avatar">
                  <Pencil className="h-3 w-3" />
                </button>
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[10px] font-bold tracking-[0.25em] text-muted-foreground">ARTIST</div>
                <div className="flex items-center gap-2">
                  <div className="truncate font-display text-3xl">{view.name}</div>
                  <button onClick={() => renameArtist(view.name)}
                    className="rounded-full border border-border bg-secondary/60 p-1.5 text-muted-foreground transition hover:border-[var(--aurora-2)]/40 hover:text-[var(--aurora-2)]"
                    title="Rename artist">
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button data-testid="artist-delete-btn" onClick={() => deleteArtist(view.name)}
                    className="rounded-full border border-border bg-secondary/60 p-1.5 text-muted-foreground transition hover:border-destructive/40 hover:text-destructive"
                    title="Delete artist">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="text-xs text-muted-foreground">{filtered.length} track{filtered.length !== 1 ? "s" : ""} · separate multiple artists with commas when editing a song</div>
              </div>
            </div>
          )}

          <input ref={playlistCoverRef} type="file" accept="image/*" className="hidden" onChange={handlePlaylistCoverFile} />

          {view.type === "playlist" && activePlaylist && (
            <div className="mb-6 flex flex-col gap-4 rounded-2xl border border-border bg-card/60 p-4 backdrop-blur md:flex-row md:items-center">
              <div className="relative">
                {activePlaylist.cover ? (
                  <img src={activePlaylist.cover} alt={activePlaylist.name} className="h-24 w-24 rounded-xl object-cover ring-2 ring-[var(--aurora-2)]/40" />
                ) : (
                  <div className="bg-aurora flex h-24 w-24 items-center justify-center rounded-xl text-3xl font-bold text-primary-foreground">
                    {activePlaylist.name.charAt(0).toUpperCase()}
                  </div>
                )}
                <button data-testid="playlist-cover-btn" onClick={triggerPlaylistCover} title="Change playlist cover"
                  className="absolute -bottom-1 -right-1 rounded-full bg-[var(--aurora-2)] p-1.5 text-primary-foreground shadow-lg transition hover:scale-110">
                  <Pencil className="h-3 w-3" />
                </button>
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[10px] font-bold tracking-[0.25em] text-muted-foreground">PLAYLIST</div>
                <div className="flex items-center gap-2">
                  <div className="truncate font-display text-3xl">{activePlaylist.name}</div>
                  <button data-testid="playlist-rename-btn" onClick={() => renamePlaylist(activePlaylist.id)} title="Rename playlist"
                    className="rounded-full border border-border bg-secondary/60 p-1.5 text-muted-foreground transition hover:border-[var(--aurora-2)]/40 hover:text-[var(--aurora-2)]">
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button data-testid="playlist-delete-btn" onClick={() => deletePlaylist(activePlaylist.id)} title="Delete playlist"
                    className="rounded-full border border-border bg-secondary/60 p-1.5 text-muted-foreground transition hover:border-[var(--aurora-1)]/40 hover:text-[var(--aurora-1)]">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="text-xs text-muted-foreground">{activePlaylist.trackIds.length} track{activePlaylist.trackIds.length !== 1 ? "s" : ""} · drag cards to reorder</div>
                <input data-testid="playlist-search" value={playlistQuery} onChange={(e) => setPlaylistQuery(e.target.value)}
                  placeholder="Search this playlist…"
                  className="mt-3 w-full max-w-sm rounded-full border border-border bg-secondary/50 px-4 py-2 text-xs outline-none focus:border-[var(--aurora-2)]/50 md:text-sm" />
              </div>
            </div>
          )}


          {isPublicView ? (
            <PublicLibrary
              myId={user?.id ?? null}
              savedSourceIds={savedSourceIds}
              playlists={playlists}
              onAdd={async (pt, opts) => { await addFromPublic(pt, opts); }}
              onAddToPlaylist={addPublicToPlaylist}
              onAddManyToPlaylist={addManyPublicToPlaylist}
              onAddManyMine={addManyFromPublic}
              onCreatePlaylist={createPlaylist}
              isAdmin={roles.admin}
              newSince={newSince}
              fixedKind={view.type === "public-videos" ? "video" : "audio"}
              title={view.type === "public-videos" ? "Public Videos" : "Public Songs"}
              subtitle={view.type === "public-videos"
                ? "Music videos shared publicly by DoMusic members — play them or add them to your own library and playlists"
                : "Songs shared publicly by DoMusic members — play them or add them to your own library and playlists"}
            />
          ) : loading ? (
            <div className="rounded-2xl border border-dashed border-border p-12 text-center text-muted-foreground">Loading your library…</div>
          ) : view.type === "artists" ? (
            artistGroups.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-border p-12 text-center text-muted-foreground">
                No artists yet. Upload tracks or assign artists by editing a track.
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-4 md:grid-cols-3 md:gap-6 lg:grid-cols-4">
                {artistGroups.map(([name, count]) => {
                  const sample = tracks.find((t) => splitArtists(t.artist).includes(name));
                  const avatar = artistAvatars[name];
                  return (
                    <div key={name} className="group relative overflow-hidden rounded-2xl border border-border bg-gradient-to-b from-card to-background text-left transition hover:-translate-y-1.5 hover:border-[var(--aurora-1)]/40 hover:shadow-[0_20px_50px_-15px_rgba(244,114,182,0.35)]">
                      <button onClick={() => setView({ type: "artist", name })} className="block w-full text-left">
                        <div className="relative aspect-square overflow-hidden">
                          <img src={trackArtwork(sample?.cover, avatar)} alt={name}
                            className={`h-full w-full object-cover transition duration-700 group-hover:scale-110 ${avatar ? "" : "scale-110 blur-[1px] brightness-75 group-hover:scale-125"}`} />
                          <div className="absolute inset-0 flex items-end bg-gradient-to-t from-black/90 via-black/20 to-transparent p-4">
                            {!avatar && (
                              <div className="bg-aurora -ml-1 mb-1 flex h-10 w-10 items-center justify-center rounded-full text-primary-foreground shadow-xl">
                                <UserIcon className="h-5 w-5" />
                              </div>
                            )}
                          </div>
                        </div>
                        <div className="p-4">
                          <div className="truncate text-base font-bold">{name}</div>
                          <div className="text-xs text-muted-foreground">{count} track{count !== 1 ? "s" : ""}</div>
                        </div>
                      </button>
                      <button onClick={(e) => { e.stopPropagation(); triggerArtistAvatarUpload(name); }}
                        className="absolute right-3 top-3 rounded-full bg-black/70 p-2 text-white opacity-0 backdrop-blur transition hover:bg-[var(--aurora-2)]/80 group-hover:opacity-100"
                        title="Set artist avatar">
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )
          ) : filtered.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border p-12 text-center text-muted-foreground">
              No tracks here yet. Click "Upload Music / Video" to add some.
            </div>
          ) : (
            <>
            <div className="mb-3 flex flex-wrap items-center justify-end gap-2">
              {(() => {
                const opt = SORT_OPTIONS.find((o) => o.key === sortKey) ?? SORT_OPTIONS[0];
                const OptIcon = opt.icon;
                const activeSort = sortKey !== "default";
                return (
                  <div className={`flex items-center gap-1 rounded-full border p-1 text-xs backdrop-blur-md transition-all ${activeSort ? "border-primary/50 bg-primary/10 shadow-[0_0_18px_-4px_hsl(var(--primary)/0.6)]" : "border-border bg-secondary/50"}`}>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <button data-testid="sort-key" className="flex items-center gap-2 rounded-full px-3 py-1 text-foreground transition-colors hover:bg-secondary">
                          {activeSort ? <OptIcon className="h-3.5 w-3.5 text-primary" /> : <ArrowUpDown className="h-3.5 w-3.5 text-muted-foreground" />}
                          <span className="text-muted-foreground">Sort:</span>
                          <span className="font-semibold">{activeSort ? opt.label : "Default"}</span>
                          {activeSort && <span className="hidden rounded-full bg-secondary px-2 py-0.5 text-[10px] text-muted-foreground sm:inline">{sortDir === "asc" ? opt.asc : opt.desc}</span>}
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-60 rounded-2xl border-border bg-popover/90 p-1.5 backdrop-blur-xl">
                        <DropdownMenuLabel className="text-[10px] uppercase tracking-widest text-muted-foreground">Sort songs by</DropdownMenuLabel>
                        <DropdownMenuSeparator />
                        {SORT_OPTIONS.map((o) => {
                          const I = o.icon; const on = o.key === sortKey;
                          return (
                            <DropdownMenuItem key={o.key} onSelect={() => setSortKey(o.key)} className={`flex cursor-pointer items-center gap-3 rounded-xl px-2.5 py-2 ${on ? "bg-primary/15 text-foreground" : ""}`}>
                              <span className={`flex h-7 w-7 items-center justify-center rounded-lg ${on ? "bg-aurora text-primary-foreground" : "bg-secondary text-muted-foreground"}`}><I className="h-3.5 w-3.5" /></span>
                              <span className="flex-1">
                                <span className="block text-sm font-medium">{o.label}</span>
                                {o.key !== "default" && <span className="block text-[10px] text-muted-foreground">{o.asc} · {o.desc}</span>}
                              </span>
                              {on && <CheckIcon className="h-4 w-4 text-primary" />}
                            </DropdownMenuItem>
                          );
                        })}
                      </DropdownMenuContent>
                    </DropdownMenu>
                    {activeSort && (
                      <>
                        <button data-testid="sort-dir" onClick={toggleSortDir} title={`Switch to ${sortDir === "asc" ? opt.desc : opt.asc}`} className="flex h-7 w-7 items-center justify-center rounded-full bg-secondary text-foreground transition-transform hover:scale-110 hover:bg-secondary/80">
                          {sortDir === "asc" ? <SortUpIcon className="h-3.5 w-3.5" /> : <SortDownIcon className="h-3.5 w-3.5" />}
                        </button>
                        <button onClick={() => setSortKey("default")} title="Clear sort" className="flex h-7 w-7 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground">
                          <XIcon className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                );
              })()}
              <div className="flex rounded-full border border-border bg-secondary/50 p-1 text-xs">
                <button data-testid="layout-list" onClick={() => setLayoutMode("list")} className={`flex items-center gap-1 rounded-full px-3 py-1 ${layoutMode === "list" ? "bg-aurora text-primary-foreground" : "text-muted-foreground"}`}><ListIcon className="h-3.5 w-3.5" /> List</button>
                <button data-testid="layout-grid" onClick={() => setLayoutMode("grid")} className={`flex items-center gap-1 rounded-full px-3 py-1 ${layoutMode === "grid" ? "bg-aurora text-primary-foreground" : "text-muted-foreground"}`}><LayoutGrid className="h-3.5 w-3.5" /> Cards</button>
              </div>
            </div>
            {layoutMode === "list" ? (
              <div className="overflow-hidden rounded-2xl border border-border bg-card/40">
                {filtered.map((t, i) => {
                  const active = t.id === currentId;
                  const sel = selected.includes(t.id);
                  return (
                    <div key={t.id} data-track-id={t.id}
                      onClick={() => (selectMode ? toggleSelect(t.id) : playFromView(t.id))}
                      draggable={view.type === "playlist"}
                      onDragStart={view.type === "playlist" ? () => { dragIdRef.current = t.id; } : undefined}
                      onDragOver={view.type === "playlist" ? (e) => e.preventDefault() : undefined}
                      onDrop={view.type === "playlist" ? (e) => {
                        e.preventDefault();
                        if (dragIdRef.current && view.type === "playlist") void reorderPlaylist(view.id, dragIdRef.current, t.id);
                        dragIdRef.current = null;
                      } : undefined}
                      className={`group flex cursor-pointer items-center gap-3 border-b border-border px-3 py-2 last:border-b-0 hover:bg-secondary/60 ${active ? "bg-secondary/70" : ""}`}>
                      {selectMode ? (
                        <button data-track-check={t.id} aria-pressed={sel} aria-label={sel ? `Deselect ${t.song}` : `Select ${t.song}`}
                          onClick={(e) => { e.stopPropagation(); toggleSelect(t.id); }} className="w-6 shrink-0">
                          {sel ? <CheckSquare className="h-4 w-4 text-[var(--aurora-2)]" /> : <Square className="h-4 w-4" />}
                        </button>
                      ) : (
                        <span className="w-6 shrink-0 text-center text-xs text-muted-foreground">
                          {active && playing ? <Pause className="mx-auto h-3.5 w-3.5 text-[var(--aurora-2)]" /> : <><span className="group-hover:hidden">{i + 1}</span><Play className="mx-auto hidden h-3.5 w-3.5 group-hover:block" /></>}
                        </span>
                      )}
                      <img src={t.cover} alt={t.song} onError={(e) => { e.currentTarget.onerror = null; e.currentTarget.src = lchaimLogo; }} className="h-10 w-10 shrink-0 rounded-md object-cover" />
                      <div className="min-w-0 flex-1">
                        <div className={`truncate text-sm font-semibold ${active ? "text-[var(--aurora-2)]" : ""}`}>{t.song}</div>
                        <div className="truncate text-xs text-muted-foreground">{t.artist}{t.kind === "video" ? " · Video" : ""}</div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button onClick={(e) => { e.stopPropagation(); toggleLike(t.id); }} className="rounded-full p-1.5 hover:bg-secondary" title="Favorite">
                          <Heart className={`h-3.5 w-3.5 ${t.liked ? "fill-[var(--aurora-1)] text-[var(--aurora-1)]" : "text-muted-foreground"}`} />
                        </button>
                        <div className="hidden items-center gap-1 group-hover:flex">
                          <button onClick={(e) => { e.stopPropagation(); setEditing({ id: t.id, song: t.song, artist: t.artist, album: t.album }); }} className="rounded-full p-1.5 hover:bg-secondary" title="Edit info / assign artist"><Pencil className="h-3.5 w-3.5" /></button>
                          {canPublish && <button onClick={(e) => { e.stopPropagation(); toggleTrackPublic(t.id); }} className="rounded-full p-1.5 hover:bg-secondary" title={t.source_track_id ? "From Community — already public" : t.is_public ? "Public — click to make private" : "Private — click to share"}>
                            {t.source_track_id ? <Lock className="h-3.5 w-3.5 opacity-40" /> : t.is_public ? <Globe2 className="h-3.5 w-3.5 text-[var(--aurora-1)]" /> : <Lock className="h-3.5 w-3.5" />}
                          </button>}
                          <button onClick={(e) => { e.stopPropagation(); if (view.type === "playlist") removeFromPlaylist(view.id, t.id); else deleteTrack(t.id); }} className="rounded-full p-1.5 hover:bg-secondary" title={view.type === "playlist" ? "Remove from playlist" : "Delete track"}><Trash2 className="h-3.5 w-3.5" /></button>
                        </div>
                        <span className="hidden w-14 items-center justify-end gap-1 text-[11px] text-muted-foreground sm:flex" title="Plays"><Eye className="h-3 w-3" />{t.plays ?? 0}</span>
                        <span className="w-10 text-right text-xs text-muted-foreground">{fmt(t.duration ?? 0)}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
            <div className="grid grid-cols-2 gap-4 md:grid-cols-3 md:gap-6 lg:grid-cols-4">
              {filtered.map((t) => {
                const active = t.id === currentId;
                return (
                  <article key={t.id} onClick={() => (selectMode && view.type !== "artists" ? toggleSelect(t.id) : playFromView(t.id))}
                    data-track-id={t.id}
                    draggable={view.type === "playlist"}
                    onDragStart={view.type === "playlist" ? () => { dragIdRef.current = t.id; } : undefined}
                    onDragOver={view.type === "playlist" ? (e) => e.preventDefault() : undefined}
                    onDrop={view.type === "playlist" ? (e) => {
                      e.preventDefault();
                      if (dragIdRef.current && view.type === "playlist") void reorderPlaylist(view.id, dragIdRef.current, t.id);
                      dragIdRef.current = null;
                    } : undefined}
                    className={["group relative cursor-pointer overflow-hidden rounded-2xl border bg-gradient-to-b from-card to-background transition duration-300",
                      "hover:-translate-y-1.5 hover:shadow-[0_20px_50px_-15px_rgba(168,85,247,0.35)]",
                      active ? "border-[var(--aurora-2)]/50 shadow-[0_0_30px_-5px_rgba(168,85,247,0.4)]" : "border-border hover:border-[var(--aurora-2)]/30"].join(" ")}>
                    <div className="relative aspect-square overflow-hidden">
                      {selectMode && view.type !== "artists" && (
                        <button data-track-check={t.id} aria-pressed={selected.includes(t.id)}
                          aria-label={selected.includes(t.id) ? `Deselect ${t.song}` : `Select ${t.song}`}
                          onClick={(e) => { e.stopPropagation(); toggleSelect(t.id); }}
                          className="absolute left-3 top-3 z-30 rounded-lg bg-black/70 p-1.5 text-white backdrop-blur">
                          {selected.includes(t.id) ? <CheckSquare className="h-4 w-4 text-[var(--aurora-2)]" /> : <Square className="h-4 w-4" />}
                        </button>
                      )}
                      <img src={t.cover} alt={t.song} onError={(e) => { e.currentTarget.onerror = null; e.currentTarget.src = lchaimLogo; }} className="h-full w-full object-cover transition duration-700 group-hover:scale-110" />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/0 to-transparent" />
                      <div className="absolute right-3 top-3 flex gap-1.5">
                        <button onClick={(e) => { e.stopPropagation(); toggleLike(t.id); }} className="rounded-full bg-black/60 p-2 backdrop-blur transition hover:scale-110" title="Favorite">
                          <Heart className={`h-3.5 w-3.5 ${t.liked ? "fill-[var(--aurora-1)] text-[var(--aurora-1)]" : "text-white"}`} />
                        </button>
                        <div className="relative">
                          <button onClick={(e) => { e.stopPropagation(); setAddToMenu(addToMenu === t.id ? null : t.id); }} className="rounded-full bg-black/60 p-2 backdrop-blur transition hover:scale-110" title="Add to playlist">
                            <ListPlus className="h-3.5 w-3.5 text-white" />
                          </button>
                          {addToMenu === t.id && (
                            <div onClick={(e) => e.stopPropagation()} className="absolute right-0 top-10 z-40 w-52 overflow-hidden rounded-xl border border-border bg-panel/95 shadow-2xl backdrop-blur-xl">
                              <div className="border-b border-border px-3 py-2 text-[10px] font-bold tracking-widest text-muted-foreground">ADD TO PLAYLIST</div>
                              {playlists.length === 0 && <div className="px-3 py-3 text-xs text-muted-foreground">No playlists yet.</div>}
                              {playlists.map((p) => (
                                <button key={p.id} onClick={() => addTrackToPlaylist(p.id, t.id)}
                                  className="flex w-full items-center justify-between px-3 py-2 text-left text-xs hover:bg-secondary" disabled={p.trackIds.includes(t.id)}>
                                  <span className="truncate">{p.name}</span>
                                  {p.trackIds.includes(t.id) && <span className="text-[10px] text-[var(--aurora-2)]">✓</span>}
                                </button>
                              ))}
                              <button onClick={() => { setAddToMenu(null); createPlaylist(); }} className="flex w-full items-center gap-2 border-t border-border px-3 py-2 text-left text-xs text-[var(--aurora-2)] hover:bg-secondary">
                                <Plus className="h-3 w-3" /> New playlist
                              </button>
                            </div>
                          )}
                        </div>
                        <button onClick={(e) => { e.stopPropagation(); setEditing({ id: t.id, song: t.song, artist: t.artist, album: t.album }); }}
                          className="rounded-full bg-black/60 p-2 backdrop-blur transition hover:scale-110 hover:bg-[var(--aurora-2)]/80"
                          title="Edit info / assign artist">
                          <Pencil className="h-3.5 w-3.5 text-white" />
                        </button>
                        {view.type === "artist" && (
                          <button onClick={(e) => { e.stopPropagation(); removeTrackFromArtist(t.id, view.name); }}
                            className="rounded-full bg-black/60 p-2 backdrop-blur transition hover:scale-110 hover:bg-[var(--aurora-2)]/80"
                            title="Remove from this artist">
                            <UserIcon className="h-3.5 w-3.5 text-white" />
                          </button>
                        )}
                        {canPublish && <button onClick={(e) => { e.stopPropagation(); toggleTrackPublic(t.id); }}
                          className={`rounded-full p-2 backdrop-blur transition hover:scale-110 ${t.is_public ? "bg-[var(--aurora-1)]/80" : "bg-black/60 hover:bg-[var(--aurora-1)]/80"}`}
                          title={t.source_track_id ? "From Community — already public" : t.is_public ? "Public — visible in the community library. Click to make private" : "Private — only you can see it. Click to share publicly"}>
                          {t.is_public ? <Globe2 className="h-3.5 w-3.5 text-white" /> : <Lock className="h-3.5 w-3.5 text-white" />}
                        </button>}
                        <button onClick={(e) => { e.stopPropagation(); if (view.type === "playlist") removeFromPlaylist(view.id, t.id); else deleteTrack(t.id); }}
                          className="rounded-full bg-black/60 p-2 backdrop-blur transition hover:scale-110 hover:bg-[var(--aurora-1)]/80"
                          title={view.type === "playlist" ? "Remove from playlist" : "Delete track"}>
                          <Trash2 className="h-3.5 w-3.5 text-white" />
                        </button>
                      </div>
                      <div className="absolute bottom-3 right-3 flex h-11 w-11 translate-y-2 items-center justify-center rounded-full bg-aurora text-primary-foreground opacity-0 shadow-xl transition duration-300 group-hover:translate-y-0 group-hover:opacity-100">
                        {active && playing ? <Pause className="h-4 w-4" /> : <Play className="ml-0.5 h-4 w-4" />}
                      </div>
                    </div>
                    <div className="p-4">
                      <div className={`truncate text-sm font-bold ${active ? "text-[var(--aurora-2)]" : ""}`}>{t.song}</div>
                      <div className="mt-1 flex items-center justify-between text-xs text-muted-foreground">
                        <span className="truncate">{t.artist}</span>
                        <span className="flex shrink-0 items-center gap-2"><span className="flex items-center gap-1" title="Plays"><Eye className="h-3 w-3" />{t.plays ?? 0}</span>{fmt(t.duration ?? 0)}</span>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
            )}
            </>
          )}
        </section>

        {/* Player */}
        <footer className="relative z-20 grid h-24 shrink-0 grid-cols-[1fr_auto] items-center gap-4 border-t border-border bg-panel/90 px-4 backdrop-blur-xl md:h-28 md:grid-cols-[1fr_auto_1fr] md:px-6">
          <div className="flex items-center gap-3 overflow-hidden">
            <img src={trackArtwork(display.cover)} alt="" onError={(e) => { e.currentTarget.onerror = null; e.currentTarget.src = lchaimLogo; }} className="h-14 w-14 rounded-xl object-cover ring-1 ring-border md:h-16 md:w-16" />
            <div className="min-w-0 flex-1 overflow-hidden">
              <div className="truncate text-sm font-bold md:text-base">{display.song}</div>
              <div className="truncate text-xs text-muted-foreground">{display.artist}</div>
            </div>
            {current && (
              <button onClick={() => toggleLike(current.id)} className="hidden p-2 md:block">
                <Heart className={`h-4 w-4 transition ${display.liked ? "fill-[var(--aurora-1)] text-[var(--aurora-1)]" : "text-muted-foreground hover:text-foreground"}`} />
              </button>
            )}
          </div>

          <div className="flex flex-col items-center gap-1.5">
            <div className="flex items-center gap-1 md:gap-2">
              <button onClick={() => setShuffle((s) => !s)} className={`hidden p-2 transition md:block ${shuffle ? "text-[var(--aurora-2)]" : "text-muted-foreground hover:text-foreground"}`}>
                <Shuffle className="h-4 w-4" />
              </button>
              <button onClick={handlePrev} className="rounded-full p-2 text-foreground transition hover:scale-110" title="Previous (Shift+←)">
                <SkipBack className="h-5 w-5" />
              </button>
              <button onClick={() => skipBy(-10)} className="relative rounded-full p-2 text-foreground transition hover:scale-110 hover:text-[var(--aurora-2)]" title="Back 10s (←)">
                <Rewind className="h-5 w-5" />
                <span className="absolute -bottom-0.5 left-1/2 -translate-x-1/2 text-[8px] font-bold">10</span>
              </button>
              <button onClick={() => setPlaying((p) => !p)} className="bg-aurora shadow-aurora flex h-12 w-12 items-center justify-center rounded-full text-primary-foreground transition hover:scale-105 hover:brightness-110 md:h-14 md:w-14">
                {playing ? <Pause className="h-5 w-5" /> : <Play className="ml-0.5 h-5 w-5" />}
              </button>
              <button onClick={() => skipBy(10)} className="relative rounded-full p-2 text-foreground transition hover:scale-110 hover:text-[var(--aurora-2)]" title="Forward 10s (→)">
                <FastForward className="h-5 w-5" />
                <span className="absolute -bottom-0.5 left-1/2 -translate-x-1/2 text-[8px] font-bold">10</span>
              </button>
              <button onClick={handleNext} className="rounded-full p-2 text-foreground transition hover:scale-110" title="Next (Shift+→)">
                <SkipForward className="h-5 w-5" />
              </button>
              <button data-testid="lyrics-btn" onClick={() => current && setShowLyrics(true)} title="Lyrics"
                className={`hidden p-2 transition md:block ${showLyrics ? "text-[var(--aurora-2)]" : "text-muted-foreground hover:text-foreground"}`}>
                <Mic2 className="h-4 w-4" />
              </button>
              <button data-testid="radio-btn" onClick={toggleRadio} title={radioOn ? "Infinite Radio on" : "Infinite Radio off"}
                className={`hidden p-2 transition md:block ${radioOn ? "text-[var(--aurora-2)]" : "text-muted-foreground hover:text-foreground"}`}>
                <InfinityIcon className="h-4 w-4" />
              </button>
              <button data-testid="repeat-btn" onClick={() => setRepeatMode((r) => (r === "off" ? "all" : r === "all" ? "one" : "off"))}
                title={repeatMode === "one" ? "Repeat one" : repeatMode === "all" ? "Repeat all" : "Repeat off"}
                className={`relative hidden p-2 transition md:block ${repeatMode !== "off" ? "text-[var(--aurora-2)]" : "text-muted-foreground hover:text-foreground"}`}>
                <Repeat className="h-4 w-4" />
                {repeatMode === "one" && <span className="absolute -bottom-0.5 right-0.5 text-[9px] font-bold leading-none">1</span>}
              </button>
            </div>
            <div className="hidden w-full max-w-md items-center gap-3 md:flex">
              <span className="w-10 text-right text-[10px] tabular-nums text-muted-foreground">{fmt(progress)}</span>
              <div onPointerDown={onSeekPointerDown} className="group relative h-2 flex-1 cursor-pointer touch-none rounded-full bg-secondary">
                <div className="bg-aurora pointer-events-none absolute inset-y-0 left-0 rounded-full transition-[width]" style={{ width: `${progressPct}%` }} />
                <div className="pointer-events-none absolute -top-1 h-4 w-4 -translate-x-1/2 rounded-full bg-white opacity-0 shadow-lg transition group-hover:opacity-100" style={{ left: `${progressPct}%` }} />
              </div>
              <span className="w-10 text-[10px] tabular-nums text-muted-foreground">{fmt(duration || 0)}</span>
            </div>
          </div>

          <div className="hidden items-center justify-end gap-3 md:flex">
            <button data-testid="btn-sampler" onClick={() => { setShowSampler((s) => !s); setShowDj(false); setShow8d(false); setShowEq(false); }} title="Sampler pads"
              className={`flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold tracking-wider transition ${showSampler ? "border-[var(--aurora-2)] text-[var(--aurora-2)] shadow-[0_0_12px_var(--aurora-2)]" : "border-border text-muted-foreground hover:text-foreground"}`}>
              <LayoutGrid className="h-3 w-3" /> PADS
            </button>
            <button data-testid="btn-dj" onClick={() => { setShowDj((s) => !s); setShow8d(false); setShowEq(false); setShowSampler(false); }} title="DJ Deck"
              className={`flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold tracking-wider transition ${djActive ? "border-[var(--aurora-1)] text-[var(--aurora-1)] shadow-[0_0_12px_var(--aurora-1)]" : "border-border text-muted-foreground hover:text-foreground"}`}>
              <Disc3 className={`h-3 w-3 ${djActive && playing ? "animate-spin" : ""}`} /> DJ
            </button>
            <button data-testid="btn-8d" onClick={() => { setShow8d((s) => !s); setShowEq(false); setShowDj(false); }} title="8D Spatial Audio"
              className={`relative rounded-full border px-2 py-0.5 text-[10px] font-bold tracking-wider transition ${spatialOn ? "border-[var(--aurora-3)] text-[var(--aurora-3)] shadow-[0_0_12px_var(--aurora-3)]" : "border-border text-muted-foreground hover:text-foreground"}`}>
              8D
              {spatialOn && <span className="absolute -right-0.5 -top-0.5 h-1.5 w-1.5 animate-ping rounded-full bg-[var(--aurora-3)]" />}
            </button>
            <button onClick={() => { setShowEq((s) => !s); setShow8d(false); }} className={`transition ${showEq ? "text-[var(--aurora-2)]" : "text-muted-foreground hover:text-foreground"}`} title="Equalizer">
              <Sliders className="h-4 w-4" />
            </button>
            {current && (
              <button onClick={downloadCurrent} className="text-muted-foreground hover:text-foreground" title="Download">
                <Download className="h-4 w-4" />
              </button>
            )}
            <button onClick={toggleFullscreen} className="text-muted-foreground hover:text-foreground" title="Fullscreen (F)">
              {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            </button>
            <button onClick={() => setMuted((m) => !m)} className="text-muted-foreground hover:text-foreground">
              {muted || volume === 0 ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
            <input type="range" min={0} max={1} step={0.01} value={muted ? 0 : volume}
              onChange={(e) => { setVolume(parseFloat(e.target.value)); setMuted(false); }}
              className="fader w-28" style={{ ["--val" as string]: `${(muted ? 0 : volume) * 100}%` }} />
          </div>

          <div onPointerDown={onSeekPointerDown} className="absolute inset-x-0 bottom-0 h-1.5 cursor-pointer touch-none bg-secondary md:hidden">
            <div className="bg-aurora pointer-events-none h-full" style={{ width: `${progressPct}%` }} />
          </div>
        </footer>
      </main>
      {showAdmin && <AdminMembersDialog onClose={() => setShowAdmin(false)} />}

      <Dialog open={!!artistDeleteTarget} onOpenChange={(o) => { if (!o) setArtistDeleteTarget(null); }}>
        <DialogContent data-testid="artist-delete-dialog" className="border-border bg-card/95 backdrop-blur-xl">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl">Delete artist "{artistDeleteTarget}"?</DialogTitle>
            <DialogDescription>
              {artistDeleteSongs.length} song{artistDeleteSongs.length !== 1 ? "s" : ""} by this artist. Choose what happens to them.
            </DialogDescription>
          </DialogHeader>
          {artistDeleteSongs.length > 0 && (
            <div className="max-h-40 space-y-1 overflow-y-auto rounded-xl border border-border bg-secondary/40 p-2 text-sm">
              {artistDeleteSongs.slice(0, 30).map((t) => (
                <div key={t.id} dir="auto" className="truncate text-muted-foreground">• {t.song}</div>
              ))}
              {artistDeleteSongs.length > 30 && <div className="text-xs text-muted-foreground">+{artistDeleteSongs.length - 30} more</div>}
            </div>
          )}
          <div className="flex flex-col gap-2">
            {artistDeleteSongs.length > 0 && (
              <button data-testid="artist-delete-all" onClick={() => { const n = artistDeleteTarget!; setArtistDeleteTarget(null); performDeleteArtist(n, true); }}
                className="rounded-xl bg-destructive px-4 py-2.5 text-sm font-semibold text-destructive-foreground transition hover:opacity-90">
                Delete artist & all {artistDeleteSongs.length} songs
              </button>
            )}
            <button data-testid="artist-delete-keep" onClick={() => { const n = artistDeleteTarget!; setArtistDeleteTarget(null); performDeleteArtist(n, false); }}
              className="rounded-xl border border-border bg-secondary px-4 py-2.5 text-sm font-semibold transition hover:bg-secondary/70">
              {artistDeleteSongs.length > 0 ? "Keep songs, remove artist only" : "Remove artist"}
            </button>
            <button onClick={() => setArtistDeleteTarget(null)}
              className="rounded-xl px-4 py-2 text-sm text-muted-foreground transition hover:text-foreground">
              Cancel
            </button>
          </div>
        </DialogContent>
      </Dialog>

      {showLyrics && current && (
        <LyricsPanel track={{ id: current.id, song: current.song, artist: current.artist, duration: duration || current.duration }}
          time={progress} onClose={() => setShowLyrics(false)}
          onSeek={(t) => { setProgress(t); if (audioRef.current) audioRef.current.currentTime = t; if (videoRef.current) videoRef.current.currentTime = t; }} />
      )}

      {/* Queue drawer */}
      {showQueue && (
        <aside data-testid="queue-drawer" className="absolute right-0 top-0 z-30 flex h-full w-[340px] flex-col border-l border-border bg-panel/95 backdrop-blur-xl">
          <div className="flex items-center justify-between border-b border-border p-5">
            <div>
              <div className="font-display text-2xl">Up Next</div>
              <div className="text-xs text-muted-foreground">{queue.length} in queue · drag to reorder</div>
            </div>
            <button onClick={() => setShowQueue(false)} className="rounded-full p-2 hover:bg-secondary"><X className="h-4 w-4" /></button>
          </div>
          <div className="flex-1 overflow-y-auto p-3">
            {queue.map((t) => (
              <div key={t.id} data-queue-id={t.id} draggable
                onDragStart={() => { queueDragRef.current = t.id; }}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => { e.preventDefault(); if (queueDragRef.current) reorderQueue(queueDragRef.current, t.id); queueDragRef.current = null; }}
                className={`group flex w-full cursor-grab items-center gap-3 rounded-xl p-2 transition hover:bg-secondary ${t.id === currentId ? "bg-secondary/70" : ""}`}>
                <button onClick={() => playTrack(t.id)} className="flex flex-1 items-center gap-3 text-left">
                  <img src={t.cover} alt="" onError={(e) => { e.currentTarget.onerror = null; e.currentTarget.src = lchaimLogo; }} className="h-11 w-11 rounded-lg object-cover" />
                  <div className="min-w-0 flex-1">
                    <div className={`truncate text-sm font-semibold ${t.id === currentId ? "text-[var(--aurora-2)]" : ""}`}>{t.song}</div>
                    <div className="truncate text-xs text-muted-foreground">{t.artist}</div>
                  </div>
                </button>
                <button onClick={() => removeFromQueue(t.id)} title="Remove from queue"
                  className="rounded-md p-1.5 text-muted-foreground opacity-0 transition hover:text-[var(--aurora-1)] group-hover:opacity-100">
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </aside>
      )}

      <audio ref={audioRef} src={!isVideo ? current?.src : undefined} crossOrigin="anonymous"
        onTimeUpdate={(e) => setProgress(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
        onEnded={handleEnded} />

      {/* Edit track dialog */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-4 backdrop-blur-sm md:items-center" onClick={() => setEditing(null)}>
          <div onClick={(e) => e.stopPropagation()} className="w-full max-w-md overflow-hidden rounded-2xl border border-border bg-panel/95 shadow-2xl backdrop-blur-xl">
            <div className="flex items-center justify-between border-b border-border p-4">
              <div className="font-display text-xl">Edit track</div>
              <button onClick={() => setEditing(null)} className="rounded-full p-1.5 hover:bg-secondary"><X className="h-4 w-4" /></button>
            </div>
            <div className="space-y-4 p-5">
              <label className="block">
                <div className="mb-1 text-[10px] font-bold tracking-widest text-muted-foreground">SONG NAME</div>
                <input value={editing.song} onChange={(e) => setEditing({ ...editing, song: e.target.value })}
                  className="w-full rounded-xl border border-border bg-secondary/60 px-3 py-2.5 text-sm focus:border-[var(--aurora-2)]/50 focus:outline-none focus:ring-2 focus:ring-[var(--aurora-2)]/20" />
              </label>
              <label className="block">
                <div className="mb-1 flex items-center justify-between text-[10px] font-bold tracking-widest text-muted-foreground">
                  <span>ARTIST</span>
                  {artistGroups.length > 0 && <span className="text-[9px] font-normal normal-case tracking-normal text-muted-foreground">Separate with commas · tap chip to add</span>}
                </div>
                <input value={editing.artist} onChange={(e) => setEditing({ ...editing, artist: e.target.value })} list="artist-list"
                  className="w-full rounded-xl border border-border bg-secondary/60 px-3 py-2.5 text-sm focus:border-[var(--aurora-2)]/50 focus:outline-none focus:ring-2 focus:ring-[var(--aurora-2)]/20" />
                <datalist id="artist-list">
                  {artistGroups.map(([name]) => <option key={name} value={name} />)}
                </datalist>
                {artistGroups.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {artistGroups.slice(0, 12).map(([name]) => (
                      <button key={name} type="button" onClick={() => {
                        const existing = editing.artist.split(/\s*,\s*/).map((s) => s.trim()).filter(Boolean);
                        if (existing.includes(name)) return;
                        const next = [...existing, name].join(", ");
                        setEditing({ ...editing, artist: next });
                      }}
                        className="rounded-full border border-border bg-secondary/60 px-2.5 py-1 text-[10px] font-semibold hover:border-[var(--aurora-1)]/40 hover:text-[var(--aurora-1)]">
                        {name}
                      </button>
                    ))}
                  </div>
                )}
              </label>
              <label className="block">
                <div className="mb-1 text-[10px] font-bold tracking-widest text-muted-foreground">ALBUM</div>
                <input value={editing.album} onChange={(e) => setEditing({ ...editing, album: e.target.value })}
                  className="w-full rounded-xl border border-border bg-secondary/60 px-3 py-2.5 text-sm focus:border-[var(--aurora-2)]/50 focus:outline-none focus:ring-2 focus:ring-[var(--aurora-2)]/20" />
              </label>
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-border bg-secondary/30 p-4">
              <button onClick={() => setEditing(null)} className="rounded-full border border-border bg-secondary/60 px-4 py-2 text-xs font-semibold hover:bg-secondary">Cancel</button>
              <button onClick={saveTrackEdits} className="bg-aurora shadow-aurora rounded-full px-5 py-2 text-xs font-bold text-primary-foreground hover:brightness-110">Save</button>
            </div>
          </div>
        </div>
      )}

      {/* Mobile control sheet (touch-first controls for shuffle/repeat/EQ/fullscreen/download) */}
      <button onClick={() => setShowMobileMenu(true)} className="absolute bottom-28 right-4 z-30 flex h-12 w-12 items-center justify-center rounded-full border border-border bg-panel/90 shadow-xl backdrop-blur-xl md:hidden" title="More">
        <MoreVertical className="h-5 w-5" />
      </button>
      {showMobileMenu && (
        <div className="fixed inset-0 z-50 flex items-end bg-black/60 backdrop-blur-sm md:hidden" onClick={() => setShowMobileMenu(false)}>
          <div onClick={(e) => e.stopPropagation()} className="w-full rounded-t-3xl border-t border-border bg-panel/95 p-5 pb-8 shadow-2xl backdrop-blur-xl">
            <div className="mx-auto mb-4 h-1.5 w-12 rounded-full bg-muted-foreground/30" />
            <div className="grid grid-cols-4 gap-3">
              <button onClick={() => { setShuffle((s) => !s); }} className={`flex flex-col items-center gap-1 rounded-2xl border border-border p-3 ${shuffle ? "border-[var(--aurora-2)]/50 text-[var(--aurora-2)]" : ""}`}>
                <Shuffle className="h-5 w-5" /><span className="text-[10px] font-semibold">Shuffle</span>
              </button>
              <button onClick={() => current && setShowLyrics(true)} className="flex flex-col items-center gap-1 rounded-2xl border border-border p-3">
                <Mic2 className="h-5 w-5" /><span className="text-[10px] font-semibold">Lyrics</span>
              </button>
              <button onClick={toggleRadio} className={`flex flex-col items-center gap-1 rounded-2xl border border-border p-3 ${radioOn ? "border-[var(--aurora-2)]/50 text-[var(--aurora-2)]" : ""}`}>
                <InfinityIcon className="h-5 w-5" /><span className="text-[10px] font-semibold">Radio</span>
              </button>
              <button onClick={() => setRepeatMode((r) => (r === "off" ? "all" : r === "all" ? "one" : "off"))} className={`flex flex-col items-center gap-1 rounded-2xl border border-border p-3 ${repeatMode !== "off" ? "border-[var(--aurora-2)]/50 text-[var(--aurora-2)]" : ""}`}>
                <Repeat className="h-5 w-5" /><span className="text-[10px] font-semibold">{repeatMode === "one" ? "Repeat 1" : repeatMode === "all" ? "Repeat all" : "Repeat"}</span>
              </button>
              <button onClick={() => { setShowMobileMenu(false); setShowEq(true); }} className="flex flex-col items-center gap-1 rounded-2xl border border-border p-3">
                <Sliders className="h-5 w-5" /><span className="text-[10px] font-semibold">EQ</span>
              </button>
              <button data-testid="mobile-sampler" onClick={() => { setShowMobileMenu(false); setShowSampler(true); setShowDj(false); setShow8d(false); setShowEq(false); }} className="flex flex-col items-center gap-1 rounded-2xl border border-border p-3">
                <LayoutGrid className="h-5 w-5" /><span className="text-[10px] font-semibold">Pads</span>
              </button>
              <button data-testid="mobile-dj" onClick={() => { setShowMobileMenu(false); setShowDj(true); setShow8d(false); setShowEq(false); }} className={`flex flex-col items-center gap-1 rounded-2xl border border-border p-3 ${djActive ? "border-[var(--aurora-1)]/50 text-[var(--aurora-1)]" : ""}`}>
                <Disc3 className="h-5 w-5" /><span className="text-[10px] font-semibold">DJ</span>
              </button>
              <button data-testid="mobile-8d" onClick={() => { setShowMobileMenu(false); setShow8d(true); setShowEq(false); setShowDj(false); }} className={`flex flex-col items-center gap-1 rounded-2xl border border-border p-3 ${spatialOn ? "border-[var(--aurora-3)]/50 text-[var(--aurora-3)]" : ""}`}>
                <span className="font-display text-base font-bold leading-5">8D</span><span className="text-[10px] font-semibold">{spatialOn ? "8D on" : "8D"}</span>
              </button>
              <button onClick={() => { setShowMobileMenu(false); toggleFullscreen(); }} className="flex flex-col items-center gap-1 rounded-2xl border border-border p-3">
                <Maximize2 className="h-5 w-5" /><span className="text-[10px] font-semibold">Full</span>
              </button>
              <button onClick={() => { setShowMobileMenu(false); if (current) downloadCurrent(); }} className="flex flex-col items-center gap-1 rounded-2xl border border-border p-3" disabled={!current}>
                <Download className="h-5 w-5" /><span className="text-[10px] font-semibold">Download</span>
              </button>
              <button onClick={() => { setShowMobileMenu(false); setShowQueue(true); }} className="flex flex-col items-center gap-1 rounded-2xl border border-border p-3">
                <ListMusic className="h-5 w-5" /><span className="text-[10px] font-semibold">Queue</span>
              </button>
              <button onClick={() => { setShowMobileMenu(false); if (current) setEditing({ id: current.id, song: current.song, artist: current.artist, album: current.album }); }} className="flex flex-col items-center gap-1 rounded-2xl border border-border p-3" disabled={!current}>
                <Pencil className="h-5 w-5" /><span className="text-[10px] font-semibold">Edit</span>
              </button>
              <button onClick={() => { setShowMobileMenu(false); setView({ type: "public-videos" }); }} className="flex flex-col items-center gap-1 rounded-2xl border border-border p-3">
                <Video className="h-5 w-5" /><span className="text-[10px] font-semibold">Public</span>
              </button>
              <button onClick={() => { setShowMobileMenu(false); setMuted((m) => !m); }} className="flex flex-col items-center gap-1 rounded-2xl border border-border p-3">
                {muted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}<span className="text-[10px] font-semibold">{muted ? "Unmute" : "Mute"}</span>
              </button>
            </div>
            <div className="mt-4 flex items-center gap-3 px-1">
              <Volume2 className="h-4 w-4 text-muted-foreground" />
              <input type="range" min={0} max={1} step={0.01} value={muted ? 0 : volume}
                onChange={(e) => { setVolume(parseFloat(e.target.value)); setMuted(false); }}
                className="flex-1 accent-[var(--aurora-2)]" />
            </div>
            <p className="mt-3 text-center text-[10px] text-muted-foreground">Swipe ← → on the cover to skip tracks · ↑↓ to skip 10s</p>
          </div>
        </div>
      )}

      {/* DJ Deck popover */}
      {showDj && (
        <div data-testid="panel-dj" className="absolute bottom-28 right-4 z-40 w-[320px] rounded-2xl border border-border bg-panel/95 p-5 shadow-2xl backdrop-blur-xl md:bottom-32 md:right-28">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <div className="font-display text-lg">DJ Deck</div>
              <div className="text-[10px] text-muted-foreground">Remix any song live</div>
            </div>
            <button onClick={() => setShowDj(false)} className="rounded-full p-1 hover:bg-secondary"><X className="h-3.5 w-3.5" /></button>
          </div>

          <div className="mb-4 grid grid-cols-2 gap-2">
            {(Object.keys(DJ_PRESETS) as DjPresetName[]).map((k) => (
              <button key={k} data-testid={`dj-preset-${k}`} onClick={() => applyDjPreset(k)}
                className={`rounded-xl border px-2 py-2 text-xs font-semibold transition ${djPreset === k ? "border-[var(--aurora-1)] text-[var(--aurora-1)] shadow-[0_0_12px_var(--aurora-1)]" : "border-border text-muted-foreground hover:text-foreground"} ${k === "clean" ? "col-span-2" : ""}`}>
                {DJ_PRESETS[k].label}
              </button>
            ))}
          </div>

          <div className="mb-4">
            <div className="mb-1 flex justify-between text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
              <span>Filter sweep</span>
              <span className="tabular-nums text-foreground">{djFilter === 0 ? "Clean" : djFilter < 0 ? `Low-pass ${Math.round(-djFilter * 100)}%` : `High-pass ${Math.round(djFilter * 100)}%`}</span>
            </div>
            <input data-testid="dj-filter" type="range" min={-1} max={1} step={0.01} value={djFilter}
              onChange={(e) => { const v = parseFloat(e.target.value); setDjFilter(Math.abs(v) < 0.04 ? 0 : v); setDjPreset("custom"); }}
              onDoubleClick={() => setDjFilter(0)}
              className="w-full accent-[var(--aurora-1)]" />
            <div className="flex justify-between text-[9px] text-muted-foreground"><span>Muffled bass</span><span>Center</span><span>Sharp highs</span></div>
          </div>

          <div className="mb-4">
            <div className="mb-1 flex justify-between text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
              <span>Speed</span><span className="tabular-nums text-foreground">{djSpeed.toFixed(2)}x</span>
            </div>
            <input data-testid="dj-speed" type="range" min={0.5} max={1.5} step={0.01} value={djSpeed}
              onChange={(e) => { setDjSpeed(parseFloat(e.target.value)); setDjPreset("custom"); }}
              className="w-full accent-[var(--aurora-2)]" />
            <div className="mt-1 flex gap-1.5">
              {[0.85, 1, 1.25].map((s) => (
                <button key={s} onClick={() => { setDjSpeed(s); setDjPreset("custom"); }}
                  className={`flex-1 rounded-lg border py-1 text-[10px] font-semibold ${djSpeed === s ? "border-[var(--aurora-2)] text-[var(--aurora-2)]" : "border-border text-muted-foreground"}`}>{s}x</button>
              ))}
            </div>
          </div>

          <div className="mb-4">
            <div className="mb-1 flex justify-between text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
              <span>Reverb</span><span className="tabular-nums text-foreground">{Math.round(djReverb * 100)}%</span>
            </div>
            <input data-testid="dj-reverb" type="range" min={0} max={1} step={0.01} value={djReverb}
              onChange={(e) => { setDjReverb(parseFloat(e.target.value)); setDjPreset("custom"); }}
              className="w-full accent-[var(--aurora-3)]" />
          </div>

          <div>
            <div className="mb-1 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Beat repeat (hold)</div>
            <div className="flex gap-1.5">
              {[0.25, 0.5, 1].map((len) => (
                <button key={len} data-testid={`dj-stutter-${len}`}
                  onPointerDown={() => startStutter(len)} onPointerUp={stopStutter} onPointerLeave={stopStutter}
                  className="flex-1 select-none rounded-lg border border-border py-2 text-[10px] font-semibold text-muted-foreground active:border-[var(--aurora-1)] active:text-[var(--aurora-1)]">
                  {len === 1 ? "1 sec" : `${len * 1000} ms`}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-4">
            <div className="mb-1 flex justify-between text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
              <span>Soundboard</span><span className="tabular-nums text-foreground">{Math.round(padVol * 100)}%</span>
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              {([["horn", "📢", "Horn"], ["brake", "🛑", "Brake"], ["sub", "💥", "808"], ["laser", "🚨", "Laser"], ["scratch", "💽", "Scratch"]] as const).map(([k, icon, label]) => (
                <button key={k} data-testid={`dj-pad-${k}`} onPointerDown={() => playPad(k)}
                  className={`flex aspect-square select-none flex-col items-center justify-center rounded-xl border text-[9px] font-semibold transition active:scale-95 ${padFlash === k ? "border-[var(--aurora-1)] text-[var(--aurora-1)] shadow-[0_0_16px_var(--aurora-1)]" : "border-border bg-secondary/40 text-muted-foreground hover:text-foreground"}`}>
                  <span className="text-lg leading-none">{icon}</span>{label}
                </button>
              ))}
            </div>
            <input data-testid="dj-pad-vol" type="range" min={0} max={1} step={0.01} value={padVol}
              onChange={(e) => setPadVol(parseFloat(e.target.value))} className="mt-2 w-full accent-[var(--aurora-1)]" />
          </div>
        </div>
      )}

      {/* Sampler launchpad */}
      {showSampler && (
        <div data-testid="panel-sampler" className="absolute bottom-28 right-4 z-40 w-[360px] rounded-2xl border border-border bg-panel/95 p-5 shadow-2xl backdrop-blur-xl md:bottom-32 md:right-36">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <div className="font-display text-lg">Sampler</div>
              <div className="text-[10px] text-muted-foreground">Tap pads or use keys 1–4 · Q–R · A–F</div>
            </div>
            <button onClick={() => setShowSampler(false)} className="rounded-full p-1 hover:bg-secondary"><X className="h-3.5 w-3.5" /></button>
          </div>
          <div className="grid grid-cols-4 gap-2">
            {SAMPLER_PADS.map(([k, key, icon, label]) => (
              <button key={k} data-testid={`sampler-pad-${k}`} onPointerDown={() => playPad(k)}
                className={`relative flex aspect-square select-none flex-col items-center justify-center rounded-xl border text-[10px] font-semibold transition active:scale-95 ${padFlash === k ? "border-[var(--aurora-2)] bg-[var(--aurora-2)]/20 text-foreground shadow-[0_0_20px_var(--aurora-2)]" : "border-border bg-secondary/40 text-muted-foreground hover:text-foreground"}`}>
                <span className="absolute left-1.5 top-1 text-[8px] uppercase opacity-60">{key}</span>
                <span className="text-xl leading-none">{icon}</span>{label}
              </button>
            ))}
          </div>
          <div className="mt-4 space-y-3 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
            <label className="block">
              <div className="mb-1 flex justify-between"><span>FX volume</span><span className="tabular-nums text-foreground">{Math.round(padVol * 100)}%</span></div>
              <input data-testid="sampler-vol" type="range" min={0} max={1} step={0.01} value={padVol} onChange={(e) => setPadVol(parseFloat(e.target.value))} className="w-full accent-[var(--aurora-2)]" />
            </label>
            <label className="block">
              <div className="mb-1 flex justify-between"><span>Pitch</span><span className="tabular-nums text-foreground">{padPitch > 0 ? "+" : ""}{padPitch} st</span></div>
              <input data-testid="sampler-pitch" type="range" min={-12} max={12} step={1} value={padPitch} onChange={(e) => setPadPitch(parseInt(e.target.value))} onDoubleClick={() => setPadPitch(0)} className="w-full accent-[var(--aurora-2)]" />
            </label>
          </div>
        </div>
      )}

      {/* 8D spatial audio popover */}
      {show8d && (
        <div data-testid="panel-8d" className="absolute bottom-28 right-4 z-40 w-[300px] rounded-2xl border border-border bg-panel/95 p-5 shadow-2xl backdrop-blur-xl md:bottom-32 md:right-24">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <div className="font-display text-lg">8D Spatial Audio</div>
              <div className="text-[10px] text-muted-foreground">Best with headphones 🎧</div>
            </div>
            <div className="flex items-center gap-2">
              <label className="flex cursor-pointer items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest">
                <input data-testid="toggle-8d" type="checkbox" checked={spatialOn} onChange={(e) => setSpatialOn(e.target.checked)} className="h-3.5 w-3.5 accent-[var(--aurora-3)]" />
                On
              </label>
              <button onClick={() => setShow8d(false)} className="rounded-full p-1 hover:bg-secondary"><X className="h-3.5 w-3.5" /></button>
            </div>
          </div>
          <div className="mb-2 flex gap-1.5">
            {([["orbit", "Auto Orbit"], ["manual", "Manual Lock"]] as const).map(([m, label]) => (
              <button key={m} data-testid={`8d-mode-${m}`} onClick={() => setSpatialMode(m)}
                className={`flex-1 rounded-full border px-2.5 py-1 text-[10px] font-semibold transition ${spatialMode === m ? "border-[var(--aurora-3)] text-[var(--aurora-3)]" : "border-border bg-secondary/60"}`}>
                {label}
              </button>
            ))}
          </div>
          <div data-testid="8d-radar"
            className="relative mx-auto mb-2 h-40 w-40 cursor-crosshair touch-none select-none rounded-full border border-border bg-secondary/40"
            onPointerDown={(e) => { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); radarDragRef.current = true; placeFromPointer(e); }}
            onPointerMove={(e) => { if (radarDragRef.current) placeFromPointer(e); }}
            onPointerUp={() => { radarDragRef.current = false; }}
            onPointerCancel={() => { radarDragRef.current = false; }}>
            <div className="pointer-events-none absolute inset-4 rounded-full border border-dashed border-border" />
            <div className="pointer-events-none absolute inset-10 rounded-full border border-dashed border-border/60" />
            <div className="pointer-events-none absolute left-1/2 top-1/2 flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-secondary text-base">🎧</div>
            <span className="pointer-events-none absolute left-1/2 top-1 -translate-x-1/2 text-[8px] font-bold text-muted-foreground">FRONT</span>
            <span className="pointer-events-none absolute bottom-1 left-1/2 -translate-x-1/2 text-[8px] font-bold text-muted-foreground">BACK</span>
            <span className="pointer-events-none absolute left-1 top-1/2 -translate-y-1/2 text-[8px] font-bold text-muted-foreground">L</span>
            <span className="pointer-events-none absolute right-1 top-1/2 -translate-y-1/2 text-[8px] font-bold text-muted-foreground">R</span>
            <div className="bg-aurora pointer-events-none absolute h-4 w-4 rounded-full shadow-[0_0_16px_var(--aurora-3)] transition-opacity"
              style={{ left: `calc(50% + ${Math.sin(spatialAngle) * 64 * dispRadius}px - 8px)`, top: `calc(50% - ${Math.cos(spatialAngle) * 64 * dispRadius}px - 8px)`, opacity: spatialOn ? 1 : 0.3 }} />
          </div>
          <div className="mb-3 text-center text-[9px] text-muted-foreground">
            {spatialMode === "manual" ? `Drag the orb · ${Math.round(((spatialAngle * 180) / Math.PI % 360 + 360) % 360)}° · ${(spatialDistance * dispRadius).toFixed(1)}m` : "Touch the radar to pin the sound anywhere"}
          </div>
          {spatialMode === "orbit" && (<>
          <div className="mb-1 flex justify-between text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
            <span>Orbit speed</span><span className="tabular-nums text-foreground">{spatialPeriod}s / lap</span>
          </div>
          <input type="range" min={3} max={16} step={1} value={19 - spatialPeriod}
            onChange={(e) => setSpatialPeriod(19 - parseInt(e.target.value))}
            className="fader w-full" style={{ ["--val" as string]: `${((16 - spatialPeriod) / 13) * 100}%` }} />
          <div className="mt-1 flex justify-between text-[9px] text-muted-foreground"><span>Slow</span><span>Fast</span></div>
          <div className="mt-3 flex gap-1.5">
            {([[1, "Clockwise ↻"], [-1, "Counter ↺"]] as const).map(([d, label]) => (
              <button key={d} onClick={() => setSpatialDir(d)}
                className={`flex-1 rounded-full border px-2.5 py-1 text-[10px] font-semibold transition ${spatialDir === d ? "border-[var(--aurora-3)] text-[var(--aurora-3)]" : "border-border bg-secondary/60"}`}>
                {label}
              </button>
            ))}
          </div>
          </>)}
          <div className="mb-1 mt-4 flex justify-between text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
            <span>Distance</span><span className="tabular-nums text-foreground">{spatialDistance.toFixed(1)}m</span>
          </div>
          <input data-testid="8d-distance" type="range" min={0.5} max={8} step={0.5} value={spatialDistance}
            onChange={(e) => setSpatialDistance(parseFloat(e.target.value))}
            className="fader w-full" style={{ ["--val" as string]: `${((spatialDistance - 0.5) / 7.5) * 100}%` }} />
          <div className="mt-1 flex justify-between text-[9px] text-muted-foreground"><span>Whisper</span><span>Grand venue</span></div>
          <div className="mb-1.5 mt-4 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Room</div>
          <div className="grid grid-cols-3 gap-1.5">
            {(Object.keys(ROOMS) as RoomName[]).map((name) => (
              <button key={name} data-testid={`8d-room-${name}`} onClick={() => setSpatialRoom(name)}
                className={`rounded-full border px-2 py-1 text-[10px] font-semibold transition ${spatialRoom === name ? "border-[var(--aurora-3)] text-[var(--aurora-3)]" : "border-border bg-secondary/60"}`}>
                {ROOMS[name].label}
              </button>
            ))}
          </div>
          {spatialRoom !== "none" && (<>
            <div className="mb-1 mt-3 flex justify-between text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
              <span>Room mix</span><span className="tabular-nums text-foreground">{Math.round(spatialRoomMix * 100)}%</span>
            </div>
            <input type="range" min={0} max={1} step={0.05} value={spatialRoomMix}
              onChange={(e) => setSpatialRoomMix(parseFloat(e.target.value))}
              className="fader w-full" style={{ ["--val" as string]: `${spatialRoomMix * 100}%` }} />
          </>)}
        </div>
      )}

      {/* Equalizer panel */}
      {showEq && (
        <div className="absolute bottom-28 right-4 z-40 w-[340px] rounded-2xl border border-border bg-panel/95 p-5 shadow-2xl backdrop-blur-xl md:bottom-32 md:right-6">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <div className="font-display text-lg">Equalizer</div>
              <div className="text-[10px] text-muted-foreground">Applies to all output — speakers, headphones, Bluetooth</div>
            </div>
            <div className="flex items-center gap-2">
              <label className="flex cursor-pointer items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest">
                <input type="checkbox" checked={eqEnabled} onChange={(e) => setEqEnabled(e.target.checked)} className="h-3.5 w-3.5 accent-[var(--aurora-2)]" />
                On
              </label>
              <button onClick={() => setShowEq(false)} className="rounded-full p-1 hover:bg-secondary"><X className="h-3.5 w-3.5" /></button>
            </div>
          </div>
          <div className="mb-2 flex flex-wrap gap-1.5">
            {Object.keys(EQ_PRESETS).map((name) => (
              <button key={name} onClick={() => { setEqGains(EQ_PRESETS[name]); setEqEnabled(true); }}
                className={`rounded-full border px-2.5 py-1 text-[10px] font-semibold transition ${name === "Bass MAX 💥" ? "border-[var(--aurora-1)]/50 bg-[var(--aurora-1)]/10 text-[var(--aurora-1)] hover:bg-[var(--aurora-1)]/20" : "border-border bg-secondary/60 hover:border-[var(--aurora-2)]/40 hover:text-[var(--aurora-2)]"}`}>
                {name}
              </button>
            ))}
          </div>
          <div className="mb-3 rounded-xl border border-[var(--aurora-1)]/20 bg-[var(--aurora-1)]/5 p-2.5">
            <div className="mb-1 flex items-center gap-1.5 text-[10px] font-bold tracking-widest text-[var(--aurora-1)]">
              <span className="inline-block h-1.5 w-1.5 rounded-full bg-[var(--aurora-1)]" />
              BASS MAX PRESET VALUES
            </div>
            <div className="grid grid-cols-5 gap-1 text-center">
              {EQ_PRESETS["Bass MAX 💥"].map((db, i) => (
                <div key={i}>
                  <div className="text-[10px] font-bold tabular-nums text-foreground">{db > 0 ? "+" : ""}{db}dB</div>
                  <div className="text-[9px] text-muted-foreground">{EQ_LABELS[i]}</div>
                </div>
              ))}
            </div>
          </div>
          <div className="flex items-end justify-between gap-2">
            {EQ_BANDS.map((_, i) => (
              <div key={i} className="flex flex-1 flex-col items-center gap-1.5">
                <span className="text-[9px] tabular-nums text-muted-foreground">{eqGains[i] > 0 ? "+" : ""}{eqGains[i]}dB</span>
                <input type="range" min={EQ_MIN} max={EQ_MAX} step={1} value={eqGains[i]}
                  onChange={(e) => {
                    const v = parseInt(e.target.value);
                    setEqGains((g) => g.map((x, idx) => (idx === i ? v : x)));
                    setEqEnabled(true);
                  }}
                  className="eq-slider" />
                <span className="text-[9px] font-bold text-muted-foreground">{EQ_LABELS[i]}</span>
              </div>
            ))}
          </div>
          <p className="mt-3 text-[10px] leading-snug text-muted-foreground">
            Tip: Bluetooth & wireless headphones use the OS audio output, so this EQ shapes their sound too. Pair your device from system settings.
          </p>
        </div>
      )}

      <style>{`
        @keyframes eq-0 { from { height: 20%; } to { height: 90%; } }
        @keyframes eq-1 { from { height: 60%; } to { height: 25%; } }
        @keyframes eq-2 { from { height: 35%; } to { height: 85%; } }
        @keyframes eq-3 { from { height: 75%; } to { height: 30%; } }
        .eq-slider {
          writing-mode: vertical-lr;
          -webkit-appearance: slider-vertical;
          appearance: slider-vertical;
          width: 18px;
          height: 120px;
          accent-color: var(--aurora-2);
        }
      `}</style>
    </div>
  );
}

/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

// GPI: the whiteboard canvas. Excalidraw, synced in real time through Plane's live server: the whiteboard is a
// hidden Plane page, and its Yjs document carries the board's elements (see logic.ts for the layout).
// Loaded lazily from root.tsx, so Excalidraw is fetched only when a whiteboard is opened.

// oxlint-disable-next-line import/no-unassigned-import -- Excalidraw styles
import "@excalidraw/excalidraw/index.css";
// oxlint-disable-next-line import/no-unassigned-import -- board styles
import "./whiteboard.css";
import type { CSSProperties, KeyboardEvent as ReactKeyboardEvent } from "react";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { HocuspocusProvider } from "@hocuspocus/provider";
import {
  CaptureUpdateAction,
  Excalidraw,
  MainMenu,
  WelcomeScreen,
  convertToExcalidrawElements,
  reconcileElements,
  restoreElements,
  viewportCoordsToSceneCoords,
} from "@excalidraw/excalidraw";
import type { RemoteExcalidrawElement } from "@excalidraw/excalidraw/data/reconcile";
import type { OrderedExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import type {
  AppState,
  BinaryFileData,
  BinaryFiles,
  Collaborator,
  DataURL,
  ExcalidrawImperativeAPI,
  ExcalidrawInitialDataState,
  SocketId,
} from "@excalidraw/excalidraw/types";
import { observer } from "mobx-react";
import { useTheme } from "next-themes";
import * as Y from "yjs";
import { LIVE_BASE_PATH, LIVE_BASE_URL } from "@plane/constants";
import { useTranslation } from "@plane/i18n";
import { EFileAssetType } from "@plane/types";
import { getEditorAssetSrc } from "@plane/utils";
import { useUser } from "@/hooks/store/user";
import { FileService } from "@/services/file.service";
import type { TElementMeta, TFileRecord, TThemeChoice } from "./logic";
import {
  AWARENESS_FIELD,
  ELEMENTS_MAP,
  FILES_MAP,
  GRID_STORAGE_KEY,
  STICKY_COLOR,
  STICKY_SIZE,
  THEME_STORAGE_KEY,
  decodeRecord,
  encodeRecord,
  getCollaboratorColor,
  getElementIdsToPrune,
  getElementsToPush,
  getStickyOrigin,
  getWhiteboardLangCode,
  isFileRecord,
  isStickyShortcut,
  parseThemeChoice,
  resolveWhiteboardTheme,
  toElementMeta,
} from "./logic";

// Excalidraw loads its fonts from here. The Docker image copies them in (apps/web/Dockerfile.gpi), so the
// board does not depend on a public CDN.
(window as unknown as { EXCALIDRAW_ASSET_PATH?: string }).EXCALIDRAW_ASSET_PATH = "/excalidraw-assets/";

const fileService = new FileService();

/** Transaction origin of this tab's own changes, so the observer skips them. */
const LOCAL_ORIGIN = "gpi-whiteboard-local";
const PUSH_THROTTLE_MS = 50;
const POINTER_THROTTLE_MS = 50;

type TAwarenessState = {
  id: string;
  username: string;
  color: { background: string; stroke: string };
  pointer?: Collaborator["pointer"];
  button?: Collaborator["button"];
  selectedElementIds?: Collaborator["selectedElementIds"];
};

const buildLiveUrl = (workspaceSlug: string, projectId: string): string => {
  const url = new URL(LIVE_BASE_URL?.trim() || window.location.origin);
  url.protocol = window.location.protocol === "https:" ? "wss" : "ws";
  url.pathname = `${LIVE_BASE_PATH}/collaboration`;
  url.searchParams.set("documentType", "project_page");
  url.searchParams.set("projectId", projectId);
  url.searchParams.set("workspaceSlug", workspaceSlug);
  return url.toString();
};

const readSharedElements = (elementsMap: Y.Map<string>): OrderedExcalidrawElement[] => {
  const elements: OrderedExcalidrawElement[] = [];
  elementsMap.forEach((raw) => {
    const element = decodeRecord<OrderedExcalidrawElement>(raw);
    if (element?.id) elements.push(element);
  });
  return elements;
};

const blobToDataUrl = (blob: Blob): Promise<DataURL> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener("load", () => resolve(reader.result as DataURL));
    reader.addEventListener("error", () => reject(reader.error ?? new Error("read failed")));
    reader.readAsDataURL(blob);
  });

// personal view settings live in the browser; storage may be unavailable (private mode), which only loses them
const readStorage = (key: string): string | null => {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
};
const writeStorage = (key: string, value: string) => {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // not saved: the setting still applies until the page is closed
  }
};

const DARK_SCHEME_QUERY = "(prefers-color-scheme: dark)";
const subscribeToColorScheme = (onChange: () => void) => {
  const query = window.matchMedia(DARK_SCHEME_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
};
const getSystemIsDark = () => window.matchMedia(DARK_SCHEME_QUERY).matches;

const IS_MAC = /Mac|iPhone|iPad/.test(navigator.userAgent);
const GRID_SHORTCUT = IS_MAC ? "⌘'" : "Ctrl+'";

const CheckIcon = (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M5 12l5 5l10 -10" />
  </svg>
);
const EmptyIcon = <svg viewBox="0 0 24 24" aria-hidden="true" />;
const StickyIcon = (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M16 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h9l7-7V5a2 2 0 0 0-2-2z" />
    <path d="M14 21v-5a2 2 0 0 1 2-2h5" />
  </svg>
);

/** Whether a keyboard event comes from a text field (Excalidraw's text editor, search, dialogs). */
const isTypingTarget = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement && !!target.closest("input, textarea, select, [contenteditable='true']");

type TSession = { doc: Y.Doc; provider: HocuspocusProvider };

type Props = {
  workspaceSlug: string;
  projectId: string;
  pageId: string;
  readOnly: boolean;
};

const WhiteboardCanvas = observer(function WhiteboardCanvas(props: Props) {
  const { workspaceSlug, projectId, pageId, readOnly: readOnlyByRole } = props;
  const { t, currentLocale } = useTranslation();
  const { resolvedTheme } = useTheme();
  const { data: currentUser } = useUser();
  const userId = currentUser?.id ?? "";
  const userName = currentUser?.display_name ?? "";

  const [session, setSession] = useState<TSession | null>(null);
  const [initialData, setInitialData] = useState<ExcalidrawInitialDataState | null>(null);
  const [isOnline, setIsOnline] = useState(true);
  const [hasFailed, setHasFailed] = useState(false);
  const [isReadOnlyScope, setIsReadOnlyScope] = useState(false);
  const [api, setApi] = useState<ExcalidrawImperativeAPI | null>(null);
  const readOnly = readOnlyByRole || isReadOnlyScope;

  // personal view settings: theme (light / dark / system; Plane's theme until chosen) and grid
  const [themeChoice, setThemeChoice] = useState<TThemeChoice | null>(() =>
    parseThemeChoice(readStorage(THEME_STORAGE_KEY))
  );
  const systemIsDark = useSyncExternalStore(subscribeToColorScheme, getSystemIsDark);
  const theme = resolveWhiteboardTheme(themeChoice, resolvedTheme, systemIsDark);
  const menuThemeChoice: TThemeChoice = themeChoice ?? theme;
  const handleThemeSelect = useCallback((choice: TThemeChoice) => {
    setThemeChoice(choice);
    writeStorage(THEME_STORAGE_KEY, choice);
  }, []);
  const themeRef = useRef(theme);
  themeRef.current = theme;
  /** Theme last reported by Excalidraw, to tell its own switches from ours. */
  const reportedThemeRef = useRef(theme);
  const [isGridEnabled, setIsGridEnabled] = useState(() => readStorage(GRID_STORAGE_KEY) === "1");
  const gridRef = useRef(isGridEnabled);

  // connect to the live server
  useEffect(() => {
    if (!userId) return;
    const doc = new Y.Doc();
    let hasSynced = false;
    const provider = new HocuspocusProvider({
      url: buildLiveUrl(workspaceSlug, projectId),
      name: pageId,
      document: doc,
      // same token as Plane's page editor: the live server checks it against the session cookie
      token: JSON.stringify({ id: userId, name: userName }),
      onAuthenticated: ({ scope }) => setIsReadOnlyScope(scope === "readonly"),
      onAuthenticationFailed: () => setHasFailed(true),
      onStatus: ({ status }) => setIsOnline(status === "connected"),
      onSynced: () => {
        if (hasSynced) return;
        hasSynced = true;
        setInitialData({
          elements: readSharedElements(doc.getMap<string>(ELEMENTS_MAP)),
          appState: { gridModeEnabled: gridRef.current },
          scrollToContent: true,
        });
      },
    });
    setSession({ doc, provider });
    return () => {
      setSession(null);
      setInitialData(null);
      setApi(null);
      provider.destroy();
      doc.destroy();
    };
  }, [workspaceSlug, projectId, pageId, userId, userName]);

  // refs for Excalidraw callbacks, which must stay stable
  const pushRef = useRef<() => void>(() => {});
  const filesRef = useRef<(files: BinaryFiles) => void>(() => {});
  const pointerRef = useRef<(payload: Pick<Collaborator, "pointer" | "button">) => void>(() => {});
  const imageErrorRef = useRef("");
  imageErrorRef.current = t("gpi.whiteboard.image_error");

  // sync the scene with the shared document
  useEffect(() => {
    if (!session || !api) return;
    const { doc, provider } = session;
    const elementsMap = doc.getMap<string>(ELEMENTS_MAP);
    const filesMap = doc.getMap<string>(FILES_MAP);
    const awareness = provider.awareness;
    /** What the shared document holds, by element id (kept in step with elementsMap). */
    const shared = new Map<string, TElementMeta>();
    const requestedFiles = new Set<string>();
    const uploadingFiles = new Set<string>();
    let pushTimer: ReturnType<typeof setTimeout> | undefined;
    let pointerTimer: ReturnType<typeof setTimeout> | undefined;
    let pendingPointer: Pick<Collaborator, "pointer" | "button"> | undefined;
    let isDisposed = false;

    // images: fetch the ones the scene shows but this tab does not have yet
    const loadMissingFiles = () => {
      const loaded = api.getFiles();
      for (const element of api.getSceneElements()) {
        if (element.type !== "image" || !element.fileId) continue;
        const fileId = element.fileId;
        if (loaded[fileId] || requestedFiles.has(fileId)) continue;
        const record = decodeRecord<TFileRecord>(filesMap.get(fileId));
        // not uploaded yet by its author: retried when the files map changes
        if (!isFileRecord(record)) continue;
        requestedFiles.add(fileId);
        const src = getEditorAssetSrc({ assetId: record.assetId, projectId, workspaceSlug });
        if (!src) continue;
        void (async () => {
          const response = await fetch(src, { credentials: "include" });
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          const dataURL = await blobToDataUrl(await response.blob());
          if (isDisposed) return;
          const file: BinaryFileData = {
            id: fileId,
            dataURL,
            mimeType: record.mimeType as BinaryFileData["mimeType"],
            created: record.created,
          };
          api.addFiles([file]);
        })().catch((error: unknown) => console.error("GPI whiteboard: image load failed", fileId, error));
      }
    };

    // images: upload the ones added in this tab, then share where they are
    const uploadNewFiles = (files: BinaryFiles) => {
      if (readOnly) return;
      for (const [fileId, file] of Object.entries(files)) {
        if (filesMap.has(fileId) || uploadingFiles.has(fileId) || requestedFiles.has(fileId)) continue;
        uploadingFiles.add(fileId);
        void (async () => {
          const blob = await (await fetch(file.dataURL)).blob();
          const extension = (file.mimeType.split("/")[1] ?? "png").split("+")[0];
          const upload = new File([blob], `whiteboard-${fileId}.${extension}`, { type: file.mimeType });
          const { asset_id } = await fileService.uploadProjectAsset(
            workspaceSlug,
            projectId,
            { entity_identifier: pageId, entity_type: EFileAssetType.PAGE_DESCRIPTION },
            upload
          );
          if (isDisposed) return;
          const record: TFileRecord = { assetId: asset_id, mimeType: file.mimeType, created: file.created };
          doc.transact(() => filesMap.set(fileId, encodeRecord(record)), LOCAL_ORIGIN);
        })().catch((error: unknown) => {
          console.error("GPI whiteboard: image upload failed", fileId, error);
          if (!isDisposed) api.setToast({ message: imageErrorRef.current, closable: true });
        });
      }
    };

    // local -> shared: elements this tab changed
    const push = () => {
      pushTimer = undefined;
      if (isDisposed || readOnly) return;
      const toPush = getElementsToPush(api.getSceneElementsIncludingDeleted(), shared);
      const toPrune = getElementIdsToPrune(shared, Date.now());
      if (toPush.length === 0 && toPrune.length === 0) return;
      doc.transact(() => {
        for (const element of toPush) {
          elementsMap.set(element.id, encodeRecord(element));
          shared.set(element.id, toElementMeta(element));
        }
        for (const id of toPrune) {
          elementsMap.delete(id);
          shared.delete(id);
        }
      }, LOCAL_ORIGIN);
    };
    const schedulePush = () => {
      if (pushTimer === undefined) pushTimer = setTimeout(push, PUSH_THROTTLE_MS);
    };

    // shared -> local: merge elements changed by others
    const applyShared = (ids: Iterable<string>) => {
      const remote: OrderedExcalidrawElement[] = [];
      for (const id of ids) {
        const raw = elementsMap.get(id);
        const element = raw === undefined ? null : decodeRecord<OrderedExcalidrawElement>(raw);
        if (!element) {
          shared.delete(id);
          continue;
        }
        shared.set(id, toElementMeta(element));
        remote.push(element);
      }
      if (remote.length > 0) {
        const restored = restoreElements(remote, null) as unknown as RemoteExcalidrawElement[];
        const elements = reconcileElements(api.getSceneElementsIncludingDeleted(), restored, api.getAppState());
        api.updateScene({ elements, captureUpdate: CaptureUpdateAction.NEVER });
      }
      loadMissingFiles();
      // where this tab's version won, send it back
      schedulePush();
    };
    const onElementsChange = (event: Y.YMapEvent<string>, transaction: Y.Transaction) => {
      if (transaction.origin === LOCAL_ORIGIN) return;
      applyShared(event.keysChanged);
    };
    const onFilesChange = () => loadMissingFiles();

    // other people on the board: cursors and avatars
    const me = { id: userId, username: userName, color: getCollaboratorColor(userId) };
    const onAwarenessChange = () => {
      if (!awareness) return;
      const collaborators = new Map<SocketId, Collaborator>();
      awareness.getStates().forEach((state, clientId) => {
        if (clientId === awareness.clientID) return;
        const peer = (state as Record<string, unknown>)[AWARENESS_FIELD] as TAwarenessState | undefined;
        if (!peer?.id) return;
        const socketId = String(clientId) as SocketId;
        collaborators.set(socketId, { ...peer, socketId });
      });
      api.updateScene({ collaborators });
    };
    const sendPointer = () => {
      pointerTimer = undefined;
      if (isDisposed || !pendingPointer) return;
      const state: TAwarenessState = {
        ...me,
        ...pendingPointer,
        selectedElementIds: api.getAppState().selectedElementIds,
      };
      provider.setAwarenessField(AWARENESS_FIELD, state);
    };

    pushRef.current = schedulePush;
    filesRef.current = uploadNewFiles;
    pointerRef.current = (payload) => {
      pendingPointer = payload;
      if (pointerTimer === undefined) pointerTimer = setTimeout(sendPointer, POINTER_THROTTLE_MS);
    };

    // changes made between the first sync and this point are merged here
    const allIds: string[] = [];
    elementsMap.forEach((_raw, id) => allIds.push(id));
    applyShared(allIds);
    api.history.clear();

    elementsMap.observe(onElementsChange);
    filesMap.observe(onFilesChange);
    awareness?.on("change", onAwarenessChange);
    provider.setAwarenessField(AWARENESS_FIELD, me);
    onAwarenessChange();

    return () => {
      // send what is still waiting for the throttle before letting go
      if (pushTimer !== undefined) {
        clearTimeout(pushTimer);
        push();
      }
      isDisposed = true;
      if (pointerTimer !== undefined) clearTimeout(pointerTimer);
      elementsMap.unobserve(onElementsChange);
      filesMap.unobserve(onFilesChange);
      awareness?.off("change", onAwarenessChange);
      pushRef.current = () => {};
      filesRef.current = () => {};
      pointerRef.current = () => {};
    };
  }, [session, api, readOnly, userId, userName, workspaceSlug, projectId, pageId]);

  const handleChange = useCallback(
    (_elements: readonly unknown[], appState: AppState, files: BinaryFiles) => {
      pushRef.current();
      filesRef.current(files);
      // the grid can also be switched from the context menu and with the shortcut: remember it from here
      if (appState.gridModeEnabled !== gridRef.current) {
        gridRef.current = appState.gridModeEnabled;
        setIsGridEnabled(appState.gridModeEnabled);
        writeStorage(GRID_STORAGE_KEY, appState.gridModeEnabled ? "1" : "0");
      }
      // Excalidraw's own theme shortcut (Alt+Shift+D) switches the theme past the menu: take it as a choice.
      // Only a switch inside Excalidraw counts: right after a menu choice it still reports the old theme once.
      if (appState.theme !== reportedThemeRef.current) {
        reportedThemeRef.current = appState.theme;
        if (appState.theme !== themeRef.current) handleThemeSelect(appState.theme);
      }
    },
    [handleThemeSelect]
  );
  const toggleGrid = useCallback(() => {
    api?.updateScene({ appState: { gridModeEnabled: !gridRef.current } });
  }, [api]);
  /** Last pointer position on the canvas, in scene coordinates: where N places a sticky note. */
  const lastPointerRef = useRef<{ x: number; y: number } | null>(null);
  const handlePointerUpdate = useCallback((payload: Pick<Collaborator, "pointer" | "button">) => {
    if (payload.pointer) lastPointerRef.current = { x: payload.pointer.x, y: payload.pointer.y };
    pointerRef.current(payload);
  }, []);

  // sticky notes: a filled square; typing starts right away, as when Enter is pressed on a selected shape
  const containerRef = useRef<HTMLDivElement>(null);
  const addSticky = useCallback(
    (atPointer: boolean) => {
      if (!api || readOnly) return;
      const appState = api.getAppState();
      const toScene = (clientX: number, clientY: number) => viewportCoordsToSceneCoords({ clientX, clientY }, appState);
      const topLeft = toScene(appState.offsetLeft, appState.offsetTop);
      const bottomRight = toScene(appState.offsetLeft + appState.width, appState.offsetTop + appState.height);
      const pointer = lastPointerRef.current;
      const isPointerVisible =
        !!pointer &&
        pointer.x >= topLeft.x &&
        pointer.x <= bottomRight.x &&
        pointer.y >= topLeft.y &&
        pointer.y <= bottomRight.y;
      const center =
        atPointer && pointer && isPointerVisible
          ? pointer
          : { x: (topLeft.x + bottomRight.x) / 2, y: (topLeft.y + bottomRight.y) / 2 };
      const [sticky] = convertToExcalidrawElements([
        {
          type: "rectangle",
          ...getStickyOrigin(center),
          width: STICKY_SIZE,
          height: STICKY_SIZE,
          backgroundColor: STICKY_COLOR,
          strokeColor: "transparent",
          fillStyle: "solid",
          strokeWidth: 1,
          roughness: 0,
          roundness: null,
        },
      ]);
      if (!sticky) return;
      api.updateScene({
        elements: [...api.getSceneElementsIncludingDeleted(), sticky],
        appState: {
          selectedElementIds: { [sticky.id]: true },
          activeTool: { ...appState.activeTool, type: "selection", customType: null },
        },
        captureUpdate: CaptureUpdateAction.IMMEDIATELY,
      });
      requestAnimationFrame(() => {
        containerRef.current
          ?.querySelector(".excalidraw")
          ?.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", code: "Enter", bubbles: true }));
      });
    },
    [api, readOnly]
  );
  const handleKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLDivElement>) => {
      if (!isStickyShortcut(event) || isTypingTarget(event.target)) return;
      event.preventDefault();
      event.stopPropagation();
      addSticky(true);
    },
    [addSticky]
  );
  const stickyLabel = t("gpi.whiteboard.sticky");
  const renderTopRightUI = useCallback(
    (isMobile: boolean) =>
      readOnly ? null : (
        <button
          type="button"
          className="gpi-whiteboard-sticky-button"
          title={`${stickyLabel} (N)`}
          aria-label={stickyLabel}
          onClick={() => addSticky(false)}
        >
          {StickyIcon}
          {!isMobile && (
            <>
              <span>{stickyLabel}</span>
              <kbd>N</kbd>
            </>
          )}
        </button>
      ),
    [addSticky, readOnly, stickyLabel]
  );

  const uiOptions = useMemo(
    () => ({
      canvasActions: {
        // the board is shared: no opening files over it, no one-click wipe, no export to an Excalidraw file
        loadScene: false,
        clearCanvas: false,
        saveToActiveFile: false,
        export: false as const,
        // the theme is chosen in the board menu (see MainMenu below)
        toggleTheme: true,
      },
    }),
    []
  );

  if (hasFailed) {
    return (
      <div className="grid size-full place-items-center p-6 text-center text-body-sm-regular text-tertiary">
        {t("gpi.whiteboard.error")}
      </div>
    );
  }

  if (!initialData) {
    return (
      <div className="grid size-full place-items-center text-body-sm-regular text-tertiary">
        {t("gpi.whiteboard.loading")}
      </div>
    );
  }

  return (
    // oxlint-disable-next-line jsx-a11y/no-static-element-interactions -- catches the N shortcut from the canvas
    <div ref={containerRef} className="gpi-whiteboard relative size-full" onKeyDown={handleKeyDown}>
      {!isOnline && (
        <div className="shadow-sm absolute top-2 left-1/2 z-10 -translate-x-1/2 rounded-md border border-subtle bg-surface-1 px-3 py-1.5 text-body-xs-regular text-secondary">
          {t("gpi.whiteboard.offline")}
        </div>
      )}
      <Excalidraw
        excalidrawAPI={setApi}
        initialData={initialData}
        onChange={handleChange}
        onPointerUpdate={handlePointerUpdate}
        isCollaborating
        viewModeEnabled={readOnly}
        theme={theme}
        langCode={getWhiteboardLangCode(currentLocale)}
        UIOptions={uiOptions}
        // AI features go through Excalidraw's servers
        aiEnabled={false}
        renderTopRightUI={renderTopRightUI}
        // keyboard shortcuts (N for a sticky, tools) work right after the board opens, without a click first;
        // the canvas is the whole point of this page, so taking focus is expected here
        // oxlint-disable-next-line jsx-a11y/no-autofocus
        autoFocus
      >
        {/* empty board: our hint instead of Excalidraw's logo */}
        <WelcomeScreen>
          <WelcomeScreen.Hints.MenuHint />
          <WelcomeScreen.Hints.ToolbarHint />
          <WelcomeScreen.Hints.HelpHint />
          <WelcomeScreen.Center>
            <WelcomeScreen.Center.Heading>{t("gpi.whiteboard.welcome")}</WelcomeScreen.Center.Heading>
          </WelcomeScreen.Center>
        </WelcomeScreen>
        {/* Excalidraw's menu without what does not fit a shared board (open file, reset canvas, social links) */}
        <MainMenu>
          <MainMenu.DefaultItems.CommandPalette />
          <MainMenu.DefaultItems.SearchMenu />
          <MainMenu.DefaultItems.SaveAsImage />
          <MainMenu.DefaultItems.Help />
          <MainMenu.Separator />
          <MainMenu.Item icon={isGridEnabled ? CheckIcon : EmptyIcon} shortcut={GRID_SHORTCUT} onSelect={toggleGrid}>
            {t("gpi.whiteboard.show_grid")}
          </MainMenu.Item>
          <div
            className="gpi-whiteboard-theme"
            style={{ "--gpi-whiteboard-theme-label": JSON.stringify(t("gpi.whiteboard.theme")) } as CSSProperties}
          >
            <MainMenu.DefaultItems.ToggleTheme allowSystemTheme theme={menuThemeChoice} onSelect={handleThemeSelect} />
          </div>
          <MainMenu.DefaultItems.ChangeCanvasBackground />
        </MainMenu>
      </Excalidraw>
    </div>
  );
});

export default WhiteboardCanvas;

import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { AnimatePresence } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import {
  can,
  DIAGRAM_LIMIT_REACHED,
  type BoardVersion,
  type BoardVersionDrawing,
} from '@canvasflow/types';
import { useActorRef, useSelector } from '@xstate/react';
import {
  arrowsAffectedBy,
  bindingAt,
  bindingPointOf,
  bindingTargetAt,
  ELBOW_PADDING,
  elbowBindingAt,
  forkArrowAt,
  junctionBinding,
  junctionCentre,
  type JunctionShape,
  elbowRouteTouches,
  arrowIsBoundTo,
  isUnroutedElbow,
  withElbowRoute,
  withPinnedBindings,
  type BindingHint,
  boundArrowPatches,
  computeBoundingRect,
  type DiagramStyle,
  BOOKMARK_SIZE,
  createBookmark,
  createEmbed,
  createText,
  isBlock,
  textBlockLayout,
  type BlockShape,
  type TextBlock,
  isArrow,
  isJunction,
  arrowLabelAnchor,
  arrowLabelFont,
  arrowLabelOf,
  withBindingsCleared,
  type ArrowShape,
  type BoardDocument,
  DEFAULT_FRAME_NAME,
  fitRectToViewport,
  FRAME_LABEL_FONT_FAMILY,
  FRAME_LABEL_FONT_SIZE,
  fontSizeOf,
  frameForShape,
  frameLabel,
  frameLabelAt,
  frameLabelBounds,
  framesIn,
  hasPointHandles,
  normalizeAngle,
  rectCentre,
  shapeAngle,
  shapeBox,
  COARSE_HIT_MARGIN,
  HIT_MARGIN,
  hitTest,
  isBookmark,
  isEmbed,
  isFrame,
  isNote,
  isTable,
  MAX_TABLE_COLUMNS,
  MAX_TABLE_ROWS,
  SELECTION_COLOR,
  tableCellAt,
  tableCellColor,
  tableCellRect,
  tableCellText,
  withTableCellColor,
  tablePatch,
  withTableCellText,
  type TableHeader,
  isText,
  isTopic,
  hasMindMap,
  layoutMindMaps,
  mindMapMermaid,
  parseOutline,
  topicsFromOutline,
  mindMapDropAt,
  mindMapForest,
  topicGrowth,
  mindMapLayoutOf,
  mindMapFoldBadgeAt,
  topicCentre,
  noteBounds,
  noteLayout,
  topicDropPatches,
  withTopicDropped,
  type TopicDrop,
  topicInk,
  withMindMapBranches,
  withMindMapRoots,
  type NoteShape,
  type TopicShape,
  isTextContainer,
  isGeo,
  isGeoKind,
  geoHasCorners,
  boxOutlineOf,
  reshapeBox,
  withEndsOnOutline,
  type BoxOutline,
  fitShapeToText,
  shapeTextLayout,
  shapeTextOf,
  canHoldList,
  listKindOf,
  listWordsOf,
  withBoxToggled,
  withListKind,
  type ListKind,
  type TextContainerShape,
  hiddenShapeIds,
  lockedShapeIds,
  lockSourcesOf,
  shapeHandleAt,
  visibleShapes,
  createFrame,
  frameBounds,
  newSlideIndex,
  slideMoveUpdates,
  slidesInOrder,
  appearEffectUpdates,
  appearMoveUpdates,
  frameIndex,
  slideEntrances,
  slideIdOf,
  type AppearEffect,
  withHandlePointInserted,
  withHandlePointMoved,
  withSegmentMoved,
  membershipAfterResize,
  parseEmbedInput,
  readBookmarkUrl,
  readPreviewImageName,
  resolveEmbed,
  type EmbedShape,
  type FrameShape,
  type ImageSource,
  MIN_BOOKMARK_HEIGHT,
  MIN_BOOKMARK_WIDTH,
  MIN_EMBED_SIZE,
  hitTestMarquee,
  type MarqueeMode,
  presenceColorFor,
  rectIntersectsViewport,
  shapeBounds,
  shapesIntersectingSegment,
  SpatialIndex,
  strokeColorFor,
  unionRect,
  type Camera,
  type FlipAxis,
  type GeoKind,
  type Rect,
  type Shape,
  type ShapeUpdate,
  type SnapGuide,
} from '@canvasflow/canvas-engine';
import {
  buildSnapTargets,
  dragSnapPoints,
  guidesEqual,
  nearestTargetPoint,
  resizeSnapPoints,
  resolveSnap,
  snappingActive,
  snapThreshold,
  worldViewport,
  NO_SNAP,
  NO_SNAP_TARGETS,
  SNAP_THRESHOLD_PX,
  type SnapTargets,
} from './snapping';
import {
  pasteNotice,
  canWriteClipboardItems,
  carriedCells,
  clipboardContentFrom,
  copyDataFor,
  copyJsonOf,
  copySubjectFor,
  copyTextOf,
  hasFlowchart,
  hasWords,
  isPasteNotice,
  mermaidFlowchart,
  pastedText,
  pastedTextWidth,
  readClipboard,
  shapesCentredOn,
  withFreshIds,
  wrappedToWidth,
  writeLateTextToClipboard,
  writeShapesToClipboard,
  writeWordsToClipboard,
  type CarriedPaste,
  type Cells,
} from './clipboard';
import {
  LibraryMenu,
  draggedLibraryEntry,
  libraryItemName,
  libraryShapesFor,
  useLibrary,
  type LibraryEntry,
} from './library';
import { screenToWorld } from './pointer/coords';
import type { TouchNavigation } from './pointer/touch-navigation';
import { useBoardItemTouchGuard } from './pointer/useBoardItemTouchGuard';
import { PEN_ERASER_BUTTON } from './pointer/usePointerEvents';
import { useLastPointerPosition } from './pointer/useLastPointerPosition';
import { CanvasStack } from './canvas/CanvasStack';
import { createDragPreview } from './canvas/drag-preview';
import { useBoardFonts } from './fonts/useBoardFonts';
import { pointerCursorValue } from './canvas/pointer-cursor';
import { bucketCursorValue } from './canvas/bucket-cursor';
import { useCameraPersistence } from './canvas/useCameraPersistence';
import { readCamera, storeCamera } from './canvas/camera-storage';
import { bucketFillColor, canvasBackgroundFor, nextBucketColor } from './properties/palette';
import { planBucketFill } from './tools/bucket-fill';
import { BucketEyedropper } from './tools/BucketEyedropper';
import { isTypingTarget } from './tools/shortcuts';
import { useCanvasResize } from './canvas/hooks/useCanvasResize';
import { useEdgeScroll } from './canvas/hooks/useEdgeScroll';
import { AppSidebar, readSidebarState, SidebarCornerButton } from './menu';
import { SidebarInset, SidebarProvider, SidebarTrigger } from '@/components/ui/sidebar';
import { PhoneToolTray, Toolbar } from './toolbar/Toolbar';
import { RandomColorsButton } from './toolbar/RandomColorsButton';
import { ToolLockButton } from './toolbar/ToolLockButton';
import { GlassDock, GlassDockItem } from '@/components/ui/glass-dock';
import { MenuGlide } from '@/components/ui/menu-look';
import { NoteEditor } from './text-editor/NoteEditor';
import { TextEditor } from './text-editor/TextEditor';
import {
  grownTopic,
  hasBranches,
  mapStyleFor,
  mindMapFromOutline,
  mindMapRootAt,
  topicTextPatch,
  withTopicBeingTyped,
  type TopicGrowth,
} from './mindmap/mind-map-ops';
import { TopicHandles } from './mindmap/TopicHandles';
import { NoteHandles } from './notes/NoteHandles';
import { NoteLikeHearts } from './notes/NoteLikeHearts';
import { ListTicks } from './text-editor/ListTicks';
import { leaveNameField, leaveTextField } from './text-editor/leave-text-field';
import { useNoteLikes } from './notes/useNoteLikes';
import {
  cameraShowing,
  freeNoteSpots,
  noteAt,
  noteBeside,
  nudgeIntoSpot,
  signedCopies,
  withArrowsFollowing,
  NOTE_SPOT_RADIUS,
  type NoteSide,
} from './notes/note-neighbours';
import { usePeerTyping, withPeerTyping } from './collab/peer-typing';
import { CellEditor } from './tables/CellEditor';
import { PeerCells } from './tables/PeerCells';
import { TABLE_HANDLES_REACH, TableHandles } from './tables/TableHandles';
import type { TableSize } from './tables/TablePicker';
import { forBlock, newInsert, writtenDay, type InsertKind } from './blocks/block-ops';
import type { BlockChoices } from './blocks/BlockRows';
import { CodeButtons } from './blocks/CodeButtons';
import { CodeEditor } from './blocks/CodeEditor';
import { DayPicker } from './blocks/DayPicker';
import type { InsertToolProps } from './blocks/InsertToolButton';
import type { TableToolProps } from './tables/TableToolButton';
import {
  clearOf,
  columnsIn,
  newTable,
  withCellsFilled,
  withSizesOf,
  withTrackCount,
} from './tables/table-ops';
import { useTableCells } from './tables/useTableCells';
import { ZoomPanel } from './zoom-panel/ZoomPanel';
import { useBackToContent } from './zoom-panel/back-to-content';
import { BackToContentButton } from './zoom-panel/BackToContentButton';
import { ExitPenModeButton } from './pointer/ExitPenModeButton';
import { zoomPanelLayout } from './zoom-panel/zoom-layout';
import { PhoneActionRow, PhoneDoneButton } from './zoom-panel/PhoneActionRow';
import { PhoneBanner, type PhoneBannerMessage } from './ui/PhoneBanner';
import { PhoneLibrarySheet } from './library/PhoneLibrarySheet';
import { LIBRARY_PACKS } from './library/library-packs';
import { PhoneSettings } from './settings/phone/PhoneSettings';
import { cn } from '@/lib/utils';
import { isPhoneCanvas } from './ui/breakpoints';
import { cameraKeepingInView } from './canvas/keep-in-view';
import { useKeyboardTop } from './hooks/useKeyboardTop';
import { accentThemeVars, selectionColorFor, useAccent, useReduceMotion } from './theme/accent';
import { ExitModeButton } from './modes/ExitModeButton';
import { toolMachine, resizeShape, resizeSnapHandle } from './machine/tool-machine';
import { useKeyboardShortcuts } from './tools/useKeyboardShortcuts';
import { CommandPalette, useEditorCommands } from './commands';
import {
  CanvasContextMenu,
  contextPressAt,
  type ContextMenuTarget,
  type MoveToBoards,
} from './context-menu';
import {
  hitTestHandles,
  hitTestRotateHandle,
  resizeCursorFor,
  ROTATE_CURSOR,
} from './selection/handles';
import { canFlipSelection, flipSelection } from './selection/flip-selection';
import {
  bindablePair,
  bindTextToShape,
  unbindableShapes,
  unbindTextFromShape,
  wrappableTexts,
  wrapTextInShape,
} from './selection/shape-text-ops';
import { useBoardDocument, useYjsShapes } from './document/useYjsDocument';
import { useBoardImages, imageFilesFromDataTransfer, pickImageFiles } from './images';
import { LaserLayer, useLaserTrails } from './laser';
import { FlowButton } from './flow/FlowButton';
import { FlowControls } from './flow/FlowControls';
import { FlowLayer } from './flow/FlowLayer';
import { FlowSteps } from './flow/FlowSteps';
import { FlowBoxPanel } from './flow/FlowBoxPanel';
import { FlowChecks } from './flow/FlowChecks';
import { FlowResults } from './flow/FlowResults';
import { FlowScenarios } from './flow/FlowScenarios';
import { useExplain } from './flow/useExplain';
import { FlowScenariosStore } from './flow/flow-scenarios-store';
import { useScenarios } from './flow/useScenarios';
import { FlowSettingsStore } from './flow/flow-settings-store';
import { LoadBadges } from './flow/LoadBadges';
import { LoadBar } from './flow/LoadBar';
import { FLOW_GAP, type FlowBarPlace } from './flow/flow-place';
import { useLoadTest } from './flow/useLoadTest';
import { useFlowMode } from './flow/useFlowMode';
import {
  CommentsLayer,
  CommentsMenu,
  anchorPoint,
  commentTargetAt,
  isPinInView,
  mentionablePeople,
  reportMentions,
  useCommentPlacement,
  useComments,
  useUnreadThreads,
  type CommentThread,
} from './comments';
// Straight from their files rather than './diagrams', whose index also brings
// in the panel: the panel is loaded on first use (below), and with it the chat
// and markdown libraries it is built on.
import { composeDiagram } from './diagrams/diagram-kit';
import { DiagramsButton } from './diagrams/DiagramsButton';
import { expandTopic } from './diagrams/diagram-client';
import { useDiagramPanel } from './diagrams/useDiagramPanel';
import type { DiagramEntry } from './diagrams/diagram-history';
import { FrameNameEditor } from './frames/FrameNameEditor';
import {
  assignmentsAfterMove,
  duplicateOffsetFor,
  membersHiddenByTheirFrame,
  shapesCapturedBy,
  withFrameMembers,
} from './frames/frame-ops';
import { useUndoState } from './document/useUndoState';
import { useBoardSync } from './sync/useBoardSync';
import {
  BranchHint,
  PanningHint,
  WelcomeScreen,
  WelcomeToolbarHint,
  WelcomeTopHint,
  shouldShowPanningHint,
  shouldShowWelcome,
  useHadContent,
} from './welcome';
import { forgetOfflineCopies } from './sync/useOfflineCache';
import { useAuthToken } from './auth/useAuthToken';
import { SignOutDialog } from './auth/SignOutDialog';
import { signOutTo } from './auth/sign-out';
import { env } from './lib/env';
import { PropertiesPanel, StyleHalo, itemStyleFromShape } from './properties';
import { boardColors } from './properties/color/board-colors';
import type { ScreenRect } from './properties/halo-placement';
import { LinkBadges, LinkBox } from './links';
import { EmbedLayer, EmbedPlacer } from './embeds';
import { useLinkCards } from './link-cards/useLinkCards';
import { pastedLinkCardUrl } from './link-cards/link-card-url';
import {
  EMBED_CLICK_MAX_MS,
  EMBED_CLICK_MAX_TRAVEL,
  EMBED_OPEN_DELAY_MS,
  embedBoxFromDrag,
  embedScreenBox,
  inEmbedMiddle,
  type PlacedBox,
} from './embeds/embed-frame';
import { LockPadlock } from './lock/LockPadlock';
import { joinableFrames, lockToggleFor, unlockAllUpdates, withoutLocked } from './lock/lock-ops';
import {
  isLinkToThisBoard,
  readShapeLink,
  shapeLinkComplete,
  shapeLinkFor,
  shapeLinkRect,
  withoutShapeLink,
  type ShapeLinkTarget,
} from './links/shape-link';
import { StatsPanel, membershipAfterStatsEdit, type StatsPatch, type StatsProperty } from './stats';
import {
  TOOL_TO_SHAPE_KIND,
  VIEW_MODE_TOOL,
  VIEW_ONLY_TOOLS,
  isPickerTool,
  type Tool,
} from './tools/tool';
import {
  IDENTITY_CAMERA,
  MAX_ZOOM,
  MIN_ZOOM,
  newShapeScale,
  type HandleIndex,
  type ItemStyle,
  type Point,
  type VertexGrab,
} from './machine/tool-machine.types';
import { ShortcutsModal } from './help';
import { KeyCaps } from './help/KeyCaps';
import { FileInput, Menu, RotateCcw } from 'lucide-react';
import {
  clearStoredAuthTokens,
  decodeJwtUser,
  decodeJwtWorkspaceId,
  sessionResumeUrl,
} from './auth/token';
import {
  announceWorkspaceChanged,
  liveBoards,
  SHARED_WITH_YOU,
  forgetSidebarLists,
  useBoardSwitcher,
  type BoardSummary,
} from './workspace';
import { useBillingReadAhead } from './billing/billing-cache';
import type { UpgradeVia } from './billing/upgrade-back';
import {
  CopyVersion,
  NameVersion,
  PhoneVersionHistory,
  VersionHistoryPanel,
  VersionPreview,
  nameVersion,
  tellingMessage,
  type NamingTarget,
  useBoardVersions,
  useRestoredVersion,
} from './version-history';
import { takeAiPanelLink } from './diagrams/panel-link';
import { announceAccountChanged } from './sync/account-events';
import {
  CursorLayer,
  FollowingChip,
  PeerList,
  PresenceChannel,
  useFollowMode,
  useIdleDetector,
  usePeerPresence,
  useSelfPresence,
} from './collab';
import { useAppTheme } from './theme';
import {
  ExportTooLargeError,
  canvasToPngBlob,
  copyPngToClipboard,
  exportScopeFor,
  renderExportCanvas,
  svgMarkup,
  useOpenBoardFile,
  useSaveBoardFile,
  type ExportScope,
  type ImageExportSettings,
} from './file';
import { ExportImageDialog } from './export';
import { downloadFile, toFileName } from './file/save-file';
import { FindBar, FindButton, useCanvasSearch } from './search';
import { AccessRevokedDialog, ShareDialog, useShareLive } from './share';
import { useBoardOverview } from './share/useBoardOverview';
import {
  SettingsDialog,
  accountDeletedUrl,
  requestAccountDeletion,
  takeDeletionResume,
  takeSettingsLink,
  type DeletionInput,
  type SettingsSectionId,
  type WorkspaceSettingsSource,
} from './settings';
import { warmAccountSecurity } from './settings/account-security-api';
import { usePreferences } from './preferences';
import { useAvatar, useAvatarUrls, useProfile } from './profile';
import { VerificationNotice } from './profile/VerificationNotice';
import { TermsNotice } from './profile/TermsNotice';
import { AnalyticsNotice, track, useUsageAnalytics } from './analytics';
import {
  LOCAL_PAGE_TITLE,
  LOCAL_USER,
  LocalAccountButton,
  SignUpPrompt,
  forgetAccountHere,
  leaveForAccount,
  rememberAccountHere,
  useCarryLocalBoard,
  useSignedIn,
  type SignUpReason,
} from './local';

import { ConfirmDialog } from './ui';
import { rich, t as translate, useI18n, useT } from './i18n';
import { CornerMark } from './ui/CornerMark';
import {
  AnimationsTab,
  newSlideRect,
  placeTemplate,
  PresentBar,
  PresentMask,
  slideCamera,
  SLIDE_SIZE,
  StepBadges,
  SlidesButton,
  SlidesPanel,
  SlideTemplatesWindow,
  type SlideLayout,
  useSavedTemplates,
  useEntrancePreview,
  usePresentation,
  usePresenter,
  PresenterPrompt,
  PresentNotes,
  PresenterView,
  presenterViewWidth,
  presentationLinkFor,
  isPresentationLink,
  withoutPresentationLink,
  useFollowers,
  canSignRemote,
  newRemoteToken,
  readRemoteToken,
  remoteLinkFor,
  signRemote,
  useRemoteControl,
  PhoneRemote,
  type RemoteCommand,
  usePresentSettings,
  slidesToPdf,
  slidesToPptx,
  type PresentSetting,
  type SlidesDownload,
  type SlidesTab,
} from './slides';
import { NoticeDialog, type Notice } from './ui/NoticeDialog';
import { BoardLoading } from './ui/BoardLoading';
import { Toast, hideToast, useToast } from './ui/Toast';

/**
 * The AI panel, desktop and phone, fetched the first time it opens. With the
 * chat thread and the markdown libraries it renders with, it is one of the
 * largest parts of the editor's code, and a board that never opens it should
 * not have to download it.
 */
const DiagramPanel = lazy(() =>
  import('./diagrams/DiagramPanel').then((m) => ({ default: m.DiagramPanel })),
);
const PhoneDiagramSheet = lazy(() =>
  import('./diagrams/PhoneDiagramSheet').then((m) => ({ default: m.PhoneDiagramSheet })),
);

/** How far left of centre a thread's pin is put when the board has to be brought to it: about half the thread beside it. */
const THREAD_LEAD = 160;

const genId = () => `shape-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

/** A link to shapes that have all gone from the board, opened or followed. */
const shapesNotFound = (): Notice => ({
  title: translate('notices.shapesNotFound'),
  body: translate('notices.shapesNotFoundBody'),
});

/** A link to a comment thread that has since been deleted, opened from an email. */
const commentNotFound = (): Notice => ({
  title: translate('notices.commentNotFound'),
  body: translate('notices.commentNotFoundBody'),
});

/** `?comment=<thread id>` — the thread a link, such as a mention email's, opens. */
const COMMENT_PARAM = 'comment';

/** One array, so "nothing is snapping" is the same value every time it is set. */
const EMPTY_GUIDES: readonly SnapGuide[] = [];

/** Likewise for "this gesture moves no bound arrows". */
const EMPTY_IDS: ReadonlySet<string> = new Set();

/**
 * How far, in screen pixels, a press on a locked shape may travel and still
 * be a click on it — which puts up its padlock — rather than the start of a
 * marquee drawn across it.
 */
const LOCK_CLICK_SLOP = 4;

/**
 * The screen delta of a move the pointer did not make — what an edge scroll
 * reports, having moved the board rather than the hand.
 */
const NO_SCREEN_DELTA: Point = { x: 0, y: 0 };

/**
 * The tools whose gesture is a shape being pulled out of a starting point.
 *
 * These are the ones where the pointer itself is worth snapping: the corner or
 * the endpoint the gesture is dragging is where the shape is going, so putting
 * it on a neighbour's edge puts the shape there too.
 */
const DRAWS_FROM_POINTER = new Set<Tool>([
  'rectangle',
  'ellipse',
  'diamond',
  'geo',
  'frame',
  'line',
  'arrow',
]);

/**
 * The two whose gesture ends at a single position rather than sweeping a box.
 *
 * The end of a line is going somewhere in particular, so it takes the nearest
 * point outright instead of lining up on each axis separately.
 */
/**
 * Resize handles on a phone, in screen pixels: drawn twice the desktop's size,
 * and caught across a finger's width — larger than drawn, so the handles stay
 * small enough not to bury a small shape.
 */
const PHONE_HANDLE_SIZE = 16;

/** A double click while a flow plays, which does nothing: a click already breaks an arrow. */
const ignorePress = () => {};

/** How long the board takes to slide aside by itself, as for the phone's style panel. */
const CAMERA_GLIDE_MS = 450;

/** The zoom panel's inset from the board's left edge, and the gap it keeps from the toolbar. */
const ZOOM_PANEL_INSET = 16;
const ZOOM_PANEL_GAP = 12;

/**
 * How wide the board must be for the way back to content to sit in the top
 * row, centred, clear of the buttons at the top right with faces among them;
 * narrower, it sits just under that row.
 */
const BACK_TO_CONTENT_TOP_ROW_WIDTH = 1100;
/**
 * Below this board width the find bar, centred at the top, would run into the
 * buttons at the top right, so the top row steps aside while it is open.
 */
const FIND_BAR_TOP_ROW_WIDTH = 1180;
/** The slides panel closed: none of the board is covered. */
const NO_INSET = { right: 0, bottom: 0 } as const;
/** The slides panel's width until the row above it has been measured, and its bounds. */
const SLIDES_WIDTH = 256;
const SLIDES_MIN_WIDTH = 240;
const SLIDES_MAX_WIDTH = 480;
/** The board's margin at the right, and the room kept between the panel and a slide shown beside it. */
const SLIDES_MARGIN = 16;

/**
 * How tightly a drag follows the pointer, per second. Higher is snappier;
 * at this the selection trails a moving pointer by about 1/22 s.
 */
const DRAG_SPRING = 44;

/**
 * How often a drag drawn ahead of the document writes it, in ms: often enough
 * for the people watching to see it move, rarely enough that the editor
 * re-rendering for it does not cost the drag its frames.
 */
const DRAG_WRITE_MS = 120;

/**
 * How quickly a stepped zoom closes on its new scale, as a time constant in
 * ms: most of the way there in three of these, about a fifth of a second.
 */
const ZOOM_EASE_MS = 65;

const reducedMotionQuery =
  typeof window !== 'undefined'
    ? window.matchMedia?.('(prefers-reduced-motion: reduce)')
    : undefined;
const prefersReducedMotion = () => reducedMotionQuery?.matches ?? false;

/** What the packs that come with the editor hold, for the phone drawer's Library row. */
const PACK_ITEM_COUNT = LIBRARY_PACKS.reduce((sum, pack) => sum + pack.items.length, 0);

/** Board units between library items placed together, side by side. */
const LIBRARY_ROW_GAP = 60;

/**
 * The menus' highlight curve, cubic-bezier(0.22, 1, 0.36, 1): off quickly,
 * then a long, soft settle. Shared so the board gliding aside moves as the
 * menus do.
 */
function liquidEase(t: number): number {
  const [x1, y1, x2, y2] = [0.22, 1, 0.36, 1];
  const bezier = (u: number, a: number, b: number) =>
    3 * a * u * (1 - u) ** 2 + 3 * b * u ** 2 * (1 - u) + u ** 3;
  // Find the curve's u for this t, then read its y there.
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (bezier(mid, x1, x2) < t) lo = mid;
    else hi = mid;
  }
  return bezier((lo + hi) / 2, y1, y2);
}
const PHONE_HANDLE_HIT = 32;

const DRAWS_AN_ENDPOINT = new Set<Tool>(['line', 'arrow']);

/**
 * How far past a shape's edge an arrow end still counts as landing on it.
 *
 * People aim an arrow at a shape, not at its outline, and an end released a
 * few pixels short reads as attached to anyone watching. Matched to the snap
 * threshold so the distance that pulls an end into line is the same distance
 * that attaches it.
 */
const ARROW_BIND_MARGIN = SNAP_THRESHOLD_PX;

/**
 * An arrow with each end attached to whatever it was released on.
 *
 * Both ends on one shape is left unattached: there is no line between a shape
 * and itself to stop at either end of, and the arrow is better left exactly
 * where it was drawn.
 */
function attachArrowEnds(arrow: ArrowShape, shapes: readonly Shape[]): ArrowShape {
  const attached = arrowEndsAttached(arrow, shapes);
  // Nothing under either end leaves the arrow exactly as it was drawn, rather
  // than writing two nulls over two nulls.
  return attached ?? arrow;
}

/**
 * The same, for one end that has been dragged somewhere new.
 *
 * That end takes hold of whatever it is let go over — or lets go, which for a
 * dragged end is an answer, where for a freshly drawn arrow landing on nothing
 * it is simply nothing to say. The other end keeps hold of what it had, at the
 * very spot it had it: an end stays where it was attached.
 */
function reattachArrowEnd(arrow: ArrowShape, index: number, shapes: readonly Shape[]): ArrowShape {
  const elbow = arrow.arrowType === 'elbow';
  const last = arrow.points.length - 1;
  // A bend is no end, and attaches to nothing.
  if (index !== 0 && index !== last) return arrow;

  const atStart = index === 0;
  const [px, py] = arrow.points[index]!;
  const point = { x: arrow.x + px, y: arrow.y + py };
  // Where the line comes in from: the bend next to this end, if there is one.
  // An elbow arrow's bends are its route, still to be worked out.
  const beside = atStart ? 1 : last - 1;
  const [ox, oy] = arrow.points[elbow ? (atStart ? last : 0) : beside]!;
  const otherPoint = { x: arrow.x + ox, y: arrow.y + oy };
  // As for an arrow just drawn: nothing locked or hidden takes hold of it.
  const targets = withoutLocked(visibleShapes(shapes), lockedShapeIds(shapes));
  const target = bindingTargetAt(targets, point, ARROW_BIND_MARGIN, arrow.id);
  // Nor the shape the other end holds: there is no line between a shape and
  // itself to stop at either end of.
  const other = atStart ? arrow.endBinding : arrow.startBinding;
  const bind = elbow ? elbowBindingAt : bindingAt;
  const binding =
    target && target.id !== other?.shapeId
      ? bind(target, point, otherPoint, ARROW_BIND_MARGIN)
      : null;

  return atStart ? { ...arrow, startBinding: binding } : { ...arrow, endBinding: binding };
}

/**
 * What to show while the end at `index` of an arrow is being drawn or dragged:
 * the shape it would attach to and the spot it would take, read off the arrow
 * as release would attach it — so the hint never promises what release will
 * not do.
 */
function bindingHintAt(
  attached: ArrowShape | null,
  index: number,
  shapes: readonly Shape[],
): BindingHint | null {
  const binding = attached ? (index === 0 ? attached.startBinding : attached.endBinding) : null;
  if (!binding) return null;
  const point = bindingPointOf(binding, new Map(shapes.map((shape) => [shape.id, shape])));
  return point ? { shapeId: binding.shapeId, point } : null;
}

/**
 * An arrow with each end attached to whatever it is over, or null when neither
 * end is over anything it could attach to.
 */
function arrowEndsAttached(arrow: ArrowShape, shapes: readonly Shape[]): ArrowShape | null {
  if (arrow.points.length !== 2) return null;

  const [first, last] = [arrow.points[0]!, arrow.points[1]!];
  const start = { x: arrow.x + first[0], y: arrow.y + first[1] };
  const end = { x: arrow.x + last[0], y: arrow.y + last[1] };

  // Nothing new attaches to a locked shape: an arrow attached to one is
  // locked with it, and one just drawn could not then be touched.
  // Nor to a hidden one, which nobody can see to aim at.
  const targets = withoutLocked(visibleShapes(shapes), lockedShapeIds(shapes));
  const startTarget = bindingTargetAt(targets, start, ARROW_BIND_MARGIN, arrow.id);
  const endTarget = bindingTargetAt(targets, end, ARROW_BIND_MARGIN, arrow.id);

  if (!startTarget && !endTarget) return null;
  if (startTarget && endTarget && startTarget.id === endTarget.id) return null;

  // Each end fixed at the spot of the outline it was let go at — see
  // `bindingAt` — and from now on it stays on that spot. An elbow arrow's
  // ends take the middle of a side instead, where its line comes in square;
  // any other line meets a branch point in its very middle, where its other
  // lines meet.
  // A branch point is narrower than the reach, which would put every end on
  // one side of it: its side is the one facing where the line is going.
  const bind = (target: Shape, point: Point, other: Point, reach: number) =>
    arrow.arrowType === 'elbow'
      ? elbowBindingAt(target, point, other, isJunction(target) ? 0 : reach)
      : isJunction(target)
        ? junctionBinding(target)
        : bindingAt(target, point, other, reach);
  return {
    ...arrow,
    startBinding: startTarget ? bind(startTarget, start, end, ARROW_BIND_MARGIN) : null,
    endBinding: endTarget ? bind(endTarget, end, start, ARROW_BIND_MARGIN) : null,
  };
}

/**
 * Arrows whose type was just changed, put into the shape the new type draws.
 *
 * One turned into an elbow arrow is routed. One turned back from an elbow
 * arrow keeps only its two ends — its bends were the route, not something
 * anyone placed — and is settled back onto what it is attached to.
 */
function rerouteRetypedArrows(
  doc: BoardDocument,
  before: readonly Shape[],
  ids: readonly string[],
): void {
  const wanted = new Set(ids);
  const was = new Map(before.filter((shape) => wanted.has(shape.id)).map((s) => [s.id, s]));
  const board = doc.getShapes();
  const byId = shapesByIdOf(board);
  const straightened: string[] = [];
  for (const shape of board) {
    const old = was.get(shape.id);
    if (!old || !isArrow(shape) || !isArrow(old) || old.arrowType === shape.arrowType) continue;
    if (shape.arrowType === 'elbow') {
      const routed = withElbowRoute(shape, byId);
      doc.updateShape(shape.id, {
        x: routed.x,
        y: routed.y,
        points: routed.points,
      } as Partial<Shape>);
    } else if (old.arrowType === 'elbow' && shape.points.length > 2) {
      const last = shape.points[shape.points.length - 1]!;
      doc.updateShape(shape.id, { points: [shape.points[0]!, last] } as Partial<Shape>);
      straightened.push(shape.id);
    }
  }
  if (straightened.length > 0) settleBoundArrowsInDocument(doc, new Set(straightened));
}

/** The board keyed by id. */
function shapesByIdOf(shapes: readonly Shape[]): Map<string, Shape> {
  return new Map(shapes.map((shape) => [shape.id, shape]));
}

/** An arrow drawn from a spot on another arrow's line: that arrow, and the spot. */
interface ForkPress {
  readonly arrowId: string;
  readonly point: Point;
}

/**
 * The arrow an arrow was started on, forked where it was started: cut in two
 * at a branch point there, each half attached to the dot and settled onto
 * what it joins, for the new arrow to leave from. Returns the branch point, or
 * null when there is nothing to fork — the arrow has gone, is locked, or the
 * spot is at one of its ends — and the new arrow is drawn as any other is.
 */
function forkArrowOnBoard(doc: BoardDocument, fork: ForkPress): JunctionShape | null {
  const board = doc.getShapes();
  const arrow = board.find((shape) => shape.id === fork.arrowId);
  if (!arrow || !isArrow(arrow) || lockedShapeIds(board).has(arrow.id)) return null;
  const split = forkArrowAt(arrow, fork.point, { junction: genId(), rest: genId() });
  if (!split) return null;
  // In the frame its arrow stands in, as the other half is.
  const junction = arrow.frameId ? { ...split.junction, frameId: arrow.frameId } : split.junction;
  doc.addShape(junction);
  doc.replaceShape(split.trunk);
  doc.addShape(split.rest);
  // An elbow half is routed afresh between what it now joins.
  for (const half of [split.trunk, split.rest]) {
    if (half.arrowType !== 'elbow' || half.routeFixed) continue;
    doc.replaceShape(withElbowRoute(half, shapesByIdOf(doc.getShapes())));
  }
  settleBoundArrowsInDocument(doc, new Set([split.trunk.id, split.rest.id]));
  return junction;
}

/**
 * An elbow arrow being drawn, as it will land: its ends attached to what they
 * are over, when arrows attach, and routed between them.
 */
function routedElbowDraft(arrow: ArrowShape, shapes: readonly Shape[], bind: boolean): ArrowShape {
  const attached = bind ? (arrowEndsAttached(arrow, shapes) ?? arrow) : arrow;
  return withElbowRoute(attached, shapesByIdOf(shapes));
}

/**
 * The same arrow with the attachment on the end at `index` let go.
 *
 * Only the two ends have one, so a bend point being dragged changes nothing.
 */
function releasedEnd(arrow: ArrowShape, index: number): ArrowShape {
  if (index === 0) return { ...arrow, startBinding: null };
  if (index === arrow.points.length - 1) return { ...arrow, endBinding: null };
  return arrow;
}

/**
 * The arrows a gesture over these shapes will have to redraw.
 *
 * Worked out once when the gesture begins so that the common case — a board
 * with no attached arrows on it — costs one pass and then nothing per frame.
 */
function affectedArrowIds(
  shapes: readonly Shape[],
  changedIds: ReadonlySet<string>,
): ReadonlySet<string> {
  const affected = arrowsAffectedBy(shapes, changedIds);
  return affected.length === 0 ? EMPTY_IDS : new Set(affected.map((arrow) => arrow.id));
}

/** The board keyed by id, for a gesture that is going to be redrawing arrows. */
function shapeMapFor(
  shapes: readonly Shape[],
  arrowIds: ReadonlySet<string>,
  wholeBoard = false,
): Map<string, Shape> {
  if (arrowIds.size === 0 && !wholeBoard) return new Map();
  return new Map(shapes.map((shape) => [shape.id, shape]));
}

/**
 * Put the named arrows back on the shapes they are attached to.
 *
 * Takes the board as a map rather than reading it from the document, because
 * this runs on every frame of a drag and reading the document means
 * deserializing and sorting every shape on it. The map is written back to as it
 * goes, so the next frame resolves against where things actually are.
 */
function settleBoundArrows(
  doc: BoardDocument,
  shapesById: Map<string, Shape>,
  arrowIds: ReadonlySet<string>,
): void {
  for (const [id, geometry] of boundArrowGeometry(shapesById, arrowIds)) {
    // An arrow following what it is attached to moves even when locked: the
    // lock holds it to that shape, and this is the shape moving it.
    doc.updateShape(id, geometry, { allowLocked: true });
  }
}

/**
 * Where the named arrows go to stay on the shapes they are attached to,
 * without writing it anywhere but the map — for a drag drawing ahead of the
 * document.
 */
function boundArrowGeometry(
  shapesById: Map<string, Shape>,
  arrowIds: ReadonlySet<string>,
): Map<string, Partial<Shape>> {
  const moved = new Map<string, Partial<Shape>>();
  const arrows: ArrowShape[] = [];
  for (const id of arrowIds) {
    const shape = shapesById.get(id);
    if (shape && isArrow(shape)) arrows.push(shape);
  }
  if (arrows.length === 0) return moved;

  for (const patch of boundArrowPatches(arrows, shapesById)) {
    const geometry = {
      x: patch.x,
      y: patch.y,
      points: patch.points,
      ...(patch.routeFixed !== undefined && { routeFixed: patch.routeFixed }),
    } as Partial<Shape>;
    moved.set(patch.id, geometry);
    shapesById.set(patch.id, { ...shapesById.get(patch.id)!, ...geometry } as Shape);
  }
  return moved;
}

const NO_ZONES: readonly Rect[] = [];

/** A box grown on every side. */
function grownRect(box: Rect, by: number): Rect {
  return { x: box.x - by, y: box.y - by, width: box.width + by * 2, height: box.height + by * 2 };
}

/**
 * Where the shapes about to move stand, as an elbow route keeps clear of
 * them — or nothing, when no elbow arrow on the board is routed for itself
 * and so none could care.
 */
function elbowDetourZones(shapes: readonly Shape[], moving: ReadonlySet<string>): readonly Rect[] {
  const routed = shapes.some(
    (shape) => isArrow(shape) && shape.arrowType === 'elbow' && !shape.routeFixed,
  );
  if (!routed) return NO_ZONES;
  const zones: Rect[] = [];
  for (const shape of shapes) {
    if (moving.has(shape.id) && !isArrow(shape))
      zones.push(grownRect(shapeBounds(shape), ELBOW_PADDING));
  }
  return zones;
}

/**
 * Elbow arrows a moving shape has come into the way of, or gone out of the
 * way of, routed again — the ones not attached to it, which are redrawn with
 * it anyway. Only arrows that route themselves: one shaped by hand keeps its
 * shape until someone changes it.
 */
function rerouteCrossedElbows(
  doc: BoardDocument,
  shapesById: Map<string, Shape>,
  moving: ReadonlySet<string>,
  startZones: readonly Rect[],
): void {
  const zones = [...startZones];
  for (const id of moving) {
    const shape = shapesById.get(id);
    if (shape && !isArrow(shape)) zones.push(grownRect(shapeBounds(shape), ELBOW_PADDING));
  }
  if (zones.length === 0) return;
  for (const shape of [...shapesById.values()]) {
    if (!isArrow(shape) || shape.arrowType !== 'elbow' || shape.routeFixed) continue;
    if (moving.has(shape.id) || arrowIsBoundTo(shape, moving)) continue;
    if (!elbowRouteTouches(shape, zones)) continue;
    const routed = withElbowRoute(shape, shapesById);
    const same =
      routed.points.length === shape.points.length &&
      routed.points.every(
        ([x, y], i) =>
          Math.abs(routed.x + x - (shape.x + shape.points[i]![0])) < 0.0005 &&
          Math.abs(routed.y + y - (shape.y + shape.points[i]![1])) < 0.0005,
      );
    if (same) continue;
    const geometry = { x: routed.x, y: routed.y, points: routed.points };
    doc.updateShape(shape.id, geometry as Partial<Shape>, { allowLocked: true });
    shapesById.set(shape.id, { ...shape, ...geometry });
  }
}

/** Everything a frame of a gesture redraws: attached arrows, then arrows it has got in the way of. */
function settleGestureArrows(
  doc: BoardDocument,
  shapesById: Map<string, Shape>,
  arrowIds: ReadonlySet<string>,
  detours: { moving: ReadonlySet<string>; zones: readonly Rect[] },
): void {
  settleBoundArrows(doc, shapesById, arrowIds);
  if (detours.zones.length > 0) {
    rerouteCrossedElbows(doc, shapesById, detours.moving, detours.zones);
  }
}

/**
 * The same, for the one-off paths — a shape committed, a nudge — where reading
 * the document once is the simplest way to be sure of what is on it.
 */
function settleBoundArrowsInDocument(doc: BoardDocument, changedIds: ReadonlySet<string>): void {
  const shapes = doc.getShapes();
  const affected = arrowsAffectedBy(shapes, changedIds);
  if (affected.length === 0) return;

  settleBoundArrows(
    doc,
    new Map(shapes.map((shape) => [shape.id, shape])),
    new Set(affected.map((arrow) => arrow.id)),
  );
}

/**
 * Let go of any arrow attached to shapes about to be deleted.
 *
 * Called before the delete rather than after, so the arrows are still looking
 * at a board where those shapes exist. Their points need no fixing — they were
 * kept true all along, so an arrow whose shape disappears simply stays where it
 * last was instead of springing back to wherever it was first drawn.
 */
function releaseArrowsFrom(doc: BoardDocument, deletedIds: readonly string[]): void {
  const going = new Set(deletedIds);
  for (const shape of doc.getShapes()) {
    if (!isArrow(shape)) continue;
    const released = withBindingsCleared(shape, going);
    if (!released) continue;
    // Letting go of a shape that is going is bookkeeping, not an edit, and a
    // locked arrow has to let go as much as any other.
    doc.updateShape(
      shape.id,
      { startBinding: released.startBinding, endBinding: released.endBinding } as Partial<Shape>,
      { allowLocked: true },
    );
  }
}

/** The steps a turn takes with Shift held: a twenty-fourth of a turn. */
const ROTATION_STEP = Math.PI / 12;
/** How near a quarter turn a free turn is pulled onto it, when snapping is on. */
const ROTATION_PULL = (3 * Math.PI) / 180;

/**
 * Where a turn lands. Shift walks it in fifteen-degree steps; otherwise it is
 * free, but pulled square when it comes within a few degrees of upright or a
 * quarter turn — the angles people most often mean to come back to — unless
 * snapping is off.
 */
function snapRotation(angle: number, stepped: boolean, snapping: boolean): number {
  if (stepped) return Math.round(angle / ROTATION_STEP) * ROTATION_STEP;
  if (!snapping) return angle;
  const square = Math.round(angle / (Math.PI / 2)) * (Math.PI / 2);
  return Math.abs(angle - square) <= ROTATION_PULL ? square : angle;
}

/**
 * Whether a resize lands where a guide would say it does.
 *
 * Snapping measures the box one drag produces, then redoes the drag with a
 * correction folded in — which only arrives where it was aimed if the box
 * tracks the drag one for one. Text is sized by a font size and the corner of
 * an image keeps its proportions, so both would land near the guide rather than
 * on it, as would a table, whose rows stop at their words; and a guide a shape
 * misses is worse than no guide at all. The linear kinds have no handle resize
 * to snap in the first place. Nor does a turned shape: its edges run across the
 * board's lines, not along them.
 */
function resizeCanSnap(shape: Shape, handle: HandleIndex): boolean {
  if (shapeAngle(shape) !== 0) return false;
  switch (shape.kind) {
    case 'text':
    case 'line':
    case 'arrow':
    case 'freehand':
    case 'table':
      return false;
    case 'image':
      return handle === 1 || handle === 3 || handle === 5 || handle === 7;
    default:
      return true;
  }
}

interface EditorProps {
  boardId: string;
  /**
   * The board kept in this browser, at the editor's own address: drawn on
   * without an account, saved in IndexedDB, and never sent to the server.
   * Whatever needs an account — sharing, comments, the library, settings —
   * offers one instead.
   */
  local?: boolean;
}

/**
 * The account the sidebar last showed, kept for as long as the tab is open.
 *
 * Every board mints its own token, and until the new one arrives there is no
 * one to name. Opening a board from the sidebar would otherwise blank the
 * account row for that moment on every switch.
 */
let lastChromeUser: {
  name: string;
  email: string | null;
  avatarUrl: string | null;
  username: string | null;
} | null = null;

export function Editor({ boardId, local = false }: EditorProps) {
  const t = useT();
  /** The editor root. Every popup portals here, for the theme tokens on it. */
  const editorRef = useRef<HTMLDivElement>(null);
  /** The space left of the sidebar: what the canvas fills and measures. */
  const containerRef = useRef<HTMLDivElement>(null);
  const { width, height } = useCanvasResize(containerRef);
  const lastPointerPosition = useLastPointerPosition();
  /**
   * Where the next paste keystroke is to land, left by a menu's paste that
   * found nothing it was allowed to read — see `pasteFromMenu`. No point means
   * wherever a paste would go anyway.
   *
   * Given up as soon as "here" stops meaning what it did: a press on the
   * board, or the view moving under it.
   */
  const pasteTargetRef = useRef<{ at: Point | undefined } | null>(null);

  /**
   * Held in state rather than read straight off the ref: a ref is still null on
   * the first render, and nothing would necessarily re-render to pick it up, so
   * popups would portal to <body> and paint with unresolved tokens.
   */
  const [editorRoot, setEditorRoot] = useState<HTMLElement | null>(null);
  useEffect(() => setEditorRoot(editorRef.current), []);

  // Read once: the sidebar owns the value from here on, and re-reading its
  // cookie mid-session would fight whatever the user has just toggled.
  const [sidebarDefaultOpen] = useState(readSidebarState);

  const {
    authToken,
    refresh: refreshAuthToken,
    refreshNow: refreshAuthTokenNow,
    accessDenied: tokenAccessDenied,
  } = useAuthToken(boardId, { enabled: !local });
  /** Whether this browser has an account signed in, asked only on the local board. */
  const signedIn = useSignedIn(local) === true;
  /** What was asked of the local board that only an account's board can do. */
  const [signUpReason, setSignUpReason] = useState<SignUpReason | null>(null);
  const hideSignUp = useCallback(() => setSignUpReason(null), []);

  const [helpOpen, setHelpOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  // Settings is opening at Delete account, because the person has just signed
  // in again in order to delete it.
  const [resumeDeletion, setResumeDeletion] = useState(false);
  // The tab Settings opens at when a link names one, such as Polar's way back.
  const [settingsSection, setSettingsSection] = useState<SettingsSectionId | undefined>();
  /**
   * A request to delete the account is out, or has gone through.
   *
   * Every session ends as part of it, and the sync-server notices within
   * seconds — often before the answer to the request has even arrived. Its
   * "session ended" would send the browser to sign in over the top of the
   * page that says what happens next, so while this is set, being told the
   * session or the board is gone is expected rather than news.
   */
  const deletingAccountRef = useRef(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [contextMenuOpen, setContextMenuOpen] = useState(false);
  /** Decided on the right-button press, so it is ready by the time the menu opens. */
  const [contextMenuTarget, setContextMenuTarget] = useState<ContextMenuTarget>('canvas');
  /**
   * The shape whose link field is open, or null. The link box shows the link
   * of any one linked shape selected; this is what makes it the field.
   */
  const [linkEditingId, setLinkEditingId] = useState<string | null>(null);
  const linkInputRef = useRef<HTMLInputElement>(null);
  /** Where the floating style bar stands, for the link box to keep clear of. */
  const [haloRect, setHaloRect] = useState<ScreenRect | null>(null);
  /**
   * The locked shapes a click has just found, whose padlock is up: the ones
   * whose own lock is holding what was clicked. Null when none is.
   */
  const [activeLock, setActiveLock] = useState<readonly string[] | null>(null);
  /** A press on a locked shape, waiting to see whether it comes up as a click. */
  // A press on a cell of the table already selected, which picks it out if
  // it comes up where it went down.
  const cellPressRef = useRef<{
    tableId: string;
    row: number;
    column: number;
    at: Point;
  } | null>(null);
  const lockPressRef = useRef<{ id: string; at: Point } | null>(null);
  /**
   * A press inside the box around the selection that landed on none of its
   * shapes — the space between two of them — waiting to see whether it comes
   * up as a click, which lets the selection go, or a drag, which moves it.
   */
  const selectionGapPressRef = useRef<Point | null>(null);
  const [resetOpen, setResetOpen] = useState(false);
  /**
   * This session has lost the board.
   *
   * Latched rather than derived, because it has to survive the teardown that
   * follows it: the socket goes, the token stops being re-mintable, and none
   * of what remains would still say why. It arrives by whichever route
   * notices first — the server pushing a revocation onto the live connection,
   * a refused reconnect, or a token refresh being turned down.
   */
  const [accessRevoked, setAccessRevoked] = useState(false);
  const showExport = useCallback(() => setExportOpen(true), []);
  const hideExport = useCallback(() => setExportOpen(false), []);
  // The local board has nothing to share yet: asking is asking for an account.
  const showShare = useCallback(
    () => (local ? setSignUpReason('share') : setShareOpen(true)),
    [local],
  );
  const hideShare = useCallback(() => setShareOpen(false), []);
  const showSettings = useCallback(() => setSettingsOpen(true), []);
  const showPrivacyChoices = useCallback(() => {
    setSettingsSection('privacy');
    setSettingsOpen(true);
  }, []);
  const hideSettings = useCallback(() => {
    setSettingsOpen(false);
    setResumeDeletion(false);
    setSettingsSection(undefined);
  }, []);
  // Toggled rather than opened: the combo that summons it is the natural way
  // to dismiss it again, and pressing it twice should leave the board alone.
  const togglePalette = useCallback(() => setPaletteOpen((open) => !open), []);
  const showReset = useCallback(() => setResetOpen(true), []);
  const hideReset = useCallback(() => setResetOpen(false), []);
  /** Shared by the open and save flows — whichever has something to report. */
  // Carries its own heading: the open, save and copy-link flows all report
  // through here, and a shared dialog titled for only one of them mislabels
  // the other two.
  // Open, save and image notices only ever report what went wrong, or what was
  // skipped, so they carry the warning tone.
  const [notice, setNotice] = useState<Notice | null>(null);
  const toast = useToast();
  const { show: showToast } = toast;
  const dismissNotice = useCallback(() => setNotice(null), []);
  const showOpenNotice = useCallback(
    (body: string) => setNotice({ title: translate('notices.openBoard'), body }),
    [],
  );
  const showSaveNotice = useCallback(
    (body: string) => setNotice({ title: translate('notices.saveBoard'), body }),
    [],
  );

  const { theme, resolvedTheme, setTheme, toggleTheme } = useAppTheme();

  // Held here rather than in the sidebar, because this is where the canvas is:
  // each switch is read from here as the behaviour behind it is built.
  const preferences = usePreferences();

  const handleShowHelp = useCallback(() => setHelpOpen(true), []);
  const handleCloseHelp = useCallback(() => setHelpOpen(false), []);

  // The token has always carried the user's name and role alongside the id;
  // until presence needed them the editor only read the id, which is why the
  // menu's account row has been showing a raw UUID.
  const user = useMemo(
    () => (local ? LOCAL_USER : authToken ? decodeJwtUser(authToken) : null),
    [local, authToken],
  );
  const userId = user?.id ?? null;
  // The name a note put down here is signed with. Nobody signs one on the
  // local board, which has no one else to tell apart. A ref, because it is
  // read where a shape is committed — a subscription, not a render.
  const noteAuthorRef = useRef<string | undefined>(undefined);
  noteAuthorRef.current = !local && user ? user.name : undefined;
  // An account has been here: the editor's own address checks for it first
  // next time, and opens its boards rather than the local board.
  const accountHere = !local && user !== null && !user.isGuest;
  useEffect(() => {
    if (accountHere) rememberAccountHere();
  }, [accountHere]);
  // The account's own library, kept across boards. A guest has none.
  const library = useLibrary({ userId, token: authToken, isGuest: user?.isGuest ?? true });
  // A phone's library is a sheet opened from the drawer, not the sidebar's row.
  const [phoneLibraryOpen, setPhoneLibraryOpen] = useState(false);
  // Diagrams generated from a description, counted against the month's
  // allowance. The panel is the one place they are asked for and placed from.
  const [diagramsOpen, setDiagramsOpen] = useState(false);
  const [diagramsMinimized, setDiagramsMinimized] = useState(false);
  const diagrams = useDiagramPanel({
    boardId,
    userId: user?.id ?? null,
    token: authToken,
    open: diagramsOpen,
    signedIn: accountHere,
  });

  // Account & Security reads the account's sign-in methods and sessions from
  // the gateway, which takes a moment. Asked for once the board has settled,
  // so the tab has them the moment it opens. Once per page: the answer is kept.
  const accountAsked = user !== null && !user.isGuest;
  useEffect(() => {
    if (!accountAsked) return;
    const timer = setTimeout(() => warmAccountSecurity(authToken), 2500);
    return () => clearTimeout(timer);
  }, [accountAsked, authToken]);

  // Back from Polar's portal, or any link to a Settings tab: open at that tab.
  useEffect(() => {
    if (!user || user.isGuest) return;
    const section = takeSettingsLink();
    if (section) {
      setSettingsSection(section);
      setSettingsOpen(true);
    }
  }, [user]);

  // Back from signing in again to delete the account: open straight at it.
  // The note is read once and is only honoured for the account that left it.
  useEffect(() => {
    if (!user || user.isGuest) return;
    if (takeDeletionResume(user.id)) {
      setResumeDeletion(true);
      setSettingsOpen(true);
    }
  }, [user]);

  /**
   * The account's own profile: the cursor colour this client publishes, and the
   * display name the settings dialog writes.
   *
   * A guest has no account behind their share link, so they are never asked for
   * one — the request would only come back 401.
   */
  const account = useProfile(user !== null && !user.isGuest, {
    // A saved name only reaches collaborators when the token carrying it is
    // reminted, so a rename asks for that at once rather than waiting for the
    // refresh already scheduled minutes out.
    onNameSaved: refreshAuthTokenNow,
    // Re-read on every remint, so a change made elsewhere — another device,
    // beyond the reach of this browser's channel — lands without a reload.
    revalidateOn: authToken,
  });
  const cursorColor = account.profile?.cursorColor ?? null;
  const usage = useUsageAnalytics(account, boardId);

  /**
   * The photo this client publishes to the board, if any.
   *
   * Only one uploaded here. A sign-in provider's generated avatar stays out of
   * presence altogether: it is not a picture of anyone, and the coloured
   * initial it would replace says more.
   */
  const publishedAvatar = account.profile?.avatarUploaded ? account.profile.avatarVersion : null;

  /** The username this account chose, published so others can @ it by name. */
  const ownUsername = account.profile?.username ?? null;

  /**
   * The account as this window shows it — the token's copy, and only that.
   *
   * The profile is the authority on what was saved, but it is loaded once and
   * never re-read, so preferring it here left a window that had not done the
   * saving showing a name the token had already replaced. The token is the one
   * copy that refreshes, and a save now prompts that refresh in every window
   * of this browser, so it is also the one that is current.
   */
  /**
   * This account's photo.
   *
   * Held here rather than in the settings dialog because the sidebar shows it
   * whether or not the dialog has ever been opened, and because the bytes live
   * in storage the gateway guards — so it takes the board's own token, and the
   * board it is being asked through.
   */
  const avatar = useAvatar({
    boardId,
    token: authToken,
    userId,
    // Undefined until the profile answers, so a photo kept from the last
    // visit stays up meanwhile.
    version: account.profile ? (account.profile.avatarVersion ?? null) : undefined,
    onChanged: account.reload,
  });

  // Nobody on the local board: its account row offers one instead.
  const chromeUser = useMemo(
    () =>
      local
        ? null
        : user
          ? { name: user.name, email: user.email, avatarUrl: avatar.url, username: ownUsername }
          : lastChromeUser,
    [local, user, avatar.url, ownUsername],
  );
  // A guest's identity is the share link's, not an account worth carrying to
  // the next board.
  useEffect(() => {
    if (user && !user.isGuest) lastChromeUser = chromeUser;
  }, [user, chromeUser]);

  // The board's identity in the rail: its title, the workspace it sits in, and
  // the rest of the account's boards. Also the only place the board's real
  // title is known — everything else here has nothing but its id.
  const boardSwitcher = useBoardSwitcher({
    boardId,
    workspaceId: authToken ? decodeJwtWorkspaceId(authToken) : null,
    local,
    localTitle: t('local.boardTitle'),
    userId: user?.id ?? null,
    account: user !== null && !user.isGuest,
    onNotice: showToast,
  });
  // Someone outside the board's workspace — let in by a share link — has no
  // board list to name it from, and the sidebar falls back to the id. The
  // gateway names it for anyone on the board, and says whose it is, which the
  // Share window tells a non-owner.
  const overview = useBoardOverview(
    boardId,
    authToken,
    !local && user !== null && user.role !== 'owner',
  );
  const boardTitle =
    boardSwitcher.title === boardId && overview ? overview.title : boardSwitcher.title;
  // The sidebar names the board by the same rule, so a guest reads its name too.
  const sidebarSwitcher = useMemo(
    () => ({ ...boardSwitcher, title: boardTitle }),
    [boardSwitcher, boardTitle],
  );
  // The tab names the board, as any document app's does. The local board keeps
  // the page's own title, which is also what search results show for it; an
  // account's board is "CanvasFlow" alone until its name has loaded.
  useEffect(() => {
    if (local) {
      document.title = LOCAL_PAGE_TITLE;
      return;
    }
    const known = boardTitle !== boardId;
    document.title = known ? `${boardTitle} — CanvasFlow` : 'CanvasFlow';
  }, [local, boardTitle, boardId]);
  // With no argument it targets the board on screen, which is what the
  // sidebar's "Rename board" row means.
  const { beginRename, canRename } = boardSwitcher;
  const handleRenameBoard = useCallback(() => beginRename(), [beginRename]);

  // Whoever runs the open board's workspace runs its sharing too, as its owner
  // does. Read from the sidebar's list, where each workspace carries one's role.
  const managesBoardWorkspace = useMemo(() => {
    const role = boardSwitcher.workspaces?.find(
      (workspace) => workspace.id === boardSwitcher.workspaceId,
    )?.role;
    return role !== undefined && can(role, 'manage-members');
  }, [boardSwitcher.workspaces, boardSwitcher.workspaceId]);
  /**
   * Runs this board's sharing: its owner, or whoever runs its workspace. Only
   * they are offered a link to the board — the board link and links to a
   * selection alike. Everyone else, in the workspace or let on by link, is
   * offered none to pass on.
   */
  const runsSharing = user?.role === 'owner' || managesBoardWorkspace;

  // Archiving is for whoever may delete the board: its owner, or whoever runs
  // its workspace — the same people who run its sharing.
  const { unarchiveBoard } = boardSwitcher;
  const unarchiveOpenBoard = useCallback(
    () => unarchiveBoard(boardId).then(refreshAuthTokenNow),
    [unarchiveBoard, boardId, refreshAuthTokenNow],
  );

  // The token says whether the board is archived, and it is what makes the
  // board read-only here. When the list says otherwise — archived or brought
  // back, here or by somebody else — the token is re-minted at once, so the
  // tools follow without waiting for the server's sweep. Once per change: if
  // the token still disagrees, the list was the stale one.
  const listArchived = boardSwitcher.archived;
  const tokenArchived = user?.archived;
  const archivedAskedRef = useRef<boolean | null>(null);
  useEffect(() => {
    if (listArchived === null || tokenArchived === undefined) return;
    if (listArchived === tokenArchived) {
      archivedAskedRef.current = null;
      return;
    }
    if (archivedAskedRef.current === listArchived) return;
    archivedAskedRef.current = listArchived;
    refreshAuthTokenNow();
  }, [listArchived, tokenArchived, refreshAuthTokenNow]);

  // Settings → Workspace is about the workspace the sidebar header names: the
  // one being browsed, else the open board's own. While the sidebar lists the
  // boards shared from other people's workspaces, there is no workspace there
  // to run, and the page says so — naming the board's real workspace and
  // pointing at one's own — rather than quietly showing one's own workspace
  // under a board that belongs to somebody else's.
  const settingsWorkspace = useMemo<WorkspaceSettingsSource>(() => {
    if (user?.isGuest || !boardSwitcher.available) return { status: 'none' };
    const { workspaces, listedId, sharedBoards } = boardSwitcher;
    if (!workspaces) return { status: 'loading' };
    if (listedId === SHARED_WITH_YOU) {
      return {
        status: 'shared',
        board: sharedBoards?.find((board) => board.id === boardId) ?? null,
        own: workspaces[0] ?? null,
      };
    }
    const workspace = workspaces.find((candidate) => candidate.id === listedId);
    return workspace ? { status: 'ready', workspace } : { status: 'loading' };
  }, [user?.isGuest, boardSwitcher, boardId]);
  useBillingReadAhead(
    settingsWorkspace.status === 'ready'
      ? settingsWorkspace.workspace.id
      : settingsWorkspace.status === 'shared'
        ? (settingsWorkspace.own?.id ?? null)
        : null,
  );
  // Settings at Billing on one workspace, listed first so the tab shows it:
  // where a delete waiting on a plan sends its owner to cancel.
  const { browseWorkspace } = boardSwitcher;
  const openBillingFor = useCallback(
    (workspaceId: string) => {
      browseWorkspace(workspaceId);
      setSettingsSection('billing');
      setSettingsOpen(true);
    },
    [browseWorkspace],
  );
  const { renameWorkspace, dismissError: dismissSwitcherError } = boardSwitcher;
  const renameWorkspaceFromSettings = useCallback(
    async (workspaceId: string, name: string) => {
      try {
        await renameWorkspace(workspaceId, name);
      } catch (err) {
        // Settings says why itself; the sidebar's menu shouldn't say it again
        // the next time it opens.
        dismissSwitcherError();
        throw err;
      }
    },
    [renameWorkspace, dismissSwitcherError],
  );

  const doc = useBoardDocument(boardId, userId);

  /**
   * Viewers may look but not touch.
   *
   * Held on the document rather than checked at each call site, so every write
   * path is covered by construction. The real enforcement is the sync-server
   * marking their socket read-only; this stops a viewer's rejected edits
   * lingering in their local doc as shapes nobody else can see.
   *
   * Defaults to read-only until a token has been decoded — briefly refusing an
   * edit is recoverable, briefly permitting one is not.
   *
   * A revoked session is read-only for the same reason and then some: there is
   * no longer a socket to reject its writes, so this is the only thing between
   * a keystroke and a shape appearing in a document nobody will ever collect.
   *
   * View mode is the same rule, chosen rather than imposed: someone reading a
   * board they could edit, who would rather not knock anything while they do.
   * It rides on this one flag so that every gate below covers it too, and so
   * that leaving it is a matter of the flag going back down.
   */
  const viewMode = preferences.values.viewMode;
  /** The slides being presented: the board shown a slide at a time, untouchable. */
  const [presenting, setPresenting] = useState(false);
  /**
   * The board's earlier versions: whoever may change the board may look back at
   * it, with an account. The gateway holds the same line; this decides what is
   * offered. By role, not by whether the board can be edited now: an archived
   * board still has its history.
   */
  const canSeeHistory =
    accountHere && !accessRevoked && (user?.role === 'owner' || user?.role === 'editor');
  const [historyOpen, setHistoryOpen] = useState(false);
  const [viewedVersion, setViewedVersion] = useState<BoardVersion | null>(null);
  /** An earlier version is over the board, which nothing may change unseen beneath it. */
  const lookingBack =
    viewedVersion !== null &&
    historyOpen &&
    canSeeHistory &&
    !preferences.values.focusMode &&
    !viewMode &&
    !presenting;
  const readOnly =
    accessRevoked || (user?.readOnly ?? true) || viewMode || presenting || lookingBack;
  /**
   * Both of the modes that put the chrome away, leaving the canvas and the one
   * button that brings it back. Focus mode keeps editing — by shortcut, since
   * the toolbar goes with everything else; view mode is the same screen with
   * `readOnly` on top and the hand as its only tool.
   */
  const chromeHidden = preferences.values.focusMode || viewMode || presenting;

  useEffect(() => {
    doc.setReadOnly(readOnly);
  }, [doc, readOnly]);
  const shapes = useYjsShapes(doc);

  // Arrows attached the old way, aiming at the middle of their shape and
  // re-aiming whenever anything moves, are fixed where they stand: as this
  // board opens for editing, and whenever one arrives later — a paste, a
  // library item, a collaborator on an older version. Nothing moves, and it is
  // not an undo step. See withPinnedBindings.
  useEffect(() => {
    if (readOnly) return;
    let byId: Map<string, Shape> | null = null;
    const pinned: ArrowShape[] = [];
    for (const shape of shapes) {
      if (!isArrow(shape)) continue;
      const aiming =
        (shape.startBinding && !shape.startBinding.precise) ||
        (shape.endBinding && !shape.endBinding.precise);
      if (!aiming) continue;
      byId ??= new Map(shapes.map((each) => [each.id, each]));
      const fixed = withPinnedBindings(shape, byId);
      if (fixed !== shape) pinned.push(fixed);
    }
    if (pinned.length > 0) doc.pinArrowBindings(pinned);

    // Elbow arrows from before they were routed are drawn as one level run
    // and one upright one, through whatever is in the way. Routed as the
    // board opens, the same way: nobody's edit, and no undo step.
    for (const shape of shapes) {
      if (!isArrow(shape) || !isUnroutedElbow(shape)) continue;
      byId ??= new Map(shapes.map((each) => [each.id, each]));
      const pin = pinned.find((each) => each.id === shape.id);
      const routed = withElbowRoute(pin ? { ...shape, ...pin } : shape, byId);
      doc.settleShape(shape.id, { x: routed.x, y: routed.y, points: routed.points });
    }
  }, [doc, shapes, readOnly]);

  const comments = useComments(doc);
  const commenting = useCommentPlacement();
  const noteLikes = useNoteLikes(doc);
  // Taken apart for the pointer handlers, which depend on these four and on
  // nothing else about it.
  const {
    begin: beginComment,
    follow: followComment,
    settle: settleComment,
    isPlacing: isPlacingComment,
  } = commenting;
  const { canUndo, canRedo } = useUndoState(doc);

  const {
    status: syncStatus,
    synced: boardSynced,
    hydrated: boardHydrated,
    notifyActivity,
    awareness,
    purgeCache,
  } = useBoardSync(doc, {
    boardId,
    apiUrl: env.VITE_API_URL,
    syncUrl: env.VITE_SYNC_URL,
    authToken,
    userId,
    onAuthError: refreshAuthToken,
    // The server changed our role on this live connection. Re-mint the token
    // so `readOnly` and the chrome follow within a second, rather than at the
    // next scheduled refresh up to five minutes away.
    onAccessChanged: refreshAuthTokenNow,
    onAccessRevoked: () => {
      if (!deletingAccountRef.current) setAccessRevoked(true);
    },
    // Signed out elsewhere, or the password was reset. The gateway's resume
    // route renews if the session is somehow still alive and otherwise lands
    // on sign-in, so this cannot strand anybody who is still signed in.
    onSessionEnded: () => {
      if (deletingAccountRef.current) return;
      window.location.href = sessionResumeUrl();
    },
    // Someone renamed a workspace, changed a board in it, or let someone onto
    // one: the sidebar and Settings re-read it.
    onWorkspaceChanged: announceWorkspaceChanged,
    // An email switch flipped in another tab: Settings, if open, re-reads it.
    onAccountChanged: announceAccountChanged,
  });

  /**
   * An account's board whose content has not arrived yet: nothing cached on
   * this device, and the server's copy still on its way. The pencil turns over
   * the empty board until it lands, rather than leaving a blank canvas that
   * looks like the board is empty. Only while there is a connection coming —
   * offline, the board is what it is — and gone the moment anything is drawn.
   */
  const waitingForBoard =
    !local &&
    !boardSynced &&
    !accessRevoked &&
    shapes.length === 0 &&
    syncStatus !== 'offline' &&
    syncStatus !== 'error';

  // The same conclusion reached the slow way: the token route refuses to mint
  // for a board this account cannot open. Covers the reload — where there is
  // no live connection to be told anything on — and someone arriving at a
  // board URL they were never on.
  useEffect(() => {
    if (tokenAccessDenied) setAccessRevoked(true);
  }, [tokenAccessDenied]);

  /**
   * Let go of the cached copy, once.
   *
   * This is what would otherwise repaint the whole board on the next visit to
   * this URL — with no server left to correct it, and no dialog either, since
   * nothing at that point would know what had happened. The document itself
   * is sealed through `readOnly` above.
   */
  const cachePurgedRef = useRef(false);
  useEffect(() => {
    if (!accessRevoked || cachePurgedRef.current) return;
    cachePurgedRef.current = true;
    void purgeCache();
  }, [accessRevoked, purgeCache]);

  const [signOutOpen, setSignOutOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const showSignOut = useCallback(() => setSignOutOpen(true), []);

  /**
   * End the session: let go of the board held on this device, then leave for
   * the web app, which is the only origin that can drop the cookie behind it.
   *
   * The cached copy goes only when the board is with the server. `connected`
   * is the strongest claim available here — the socket is up and the document
   * has had somewhere to go — and it is a claim about the connection, not an
   * acknowledgement from the server. Anything weaker than that and the cache
   * is the only copy of the last few minutes' work, so it stays: the store is
   * namespaced per user, so signing back in picks it up and sends it, while
   * deleting it here would be the one part of signing out that cannot be
   * undone by signing in again. The dialog says which of the two is happening.
   */
  const handleSignOut = useCallback(async () => {
    setSigningOut(true);
    if (syncStatus === 'connected') {
      try {
        await purgeCache();
      } catch (err) {
        // Never at the cost of the sign-out itself: a cache that refused to be
        // deleted is a worse outcome than a session that stayed open.
        console.error('Failed to discard the cached board on sign out:', err);
      }
    }
    // The editor's address opens the local board again from now on, at once.
    forgetAccountHere();
    forgetSidebarLists();
    signOutTo(env.VITE_WEB_URL);
  }, [syncStatus, purgeCache]);

  /**
   * Ask for the account to be deleted, and once it is, leave.
   *
   * A refusal — a wrong password, a sign-in too old — is thrown back to the
   * dialog, which says so, and everything carries on. Once it goes through,
   * every session the account had has ended, this one's included.
   *
   * Unlike signing out, nothing cached here is worth keeping then: with no
   * session left there is no way to send an unsynced edit anywhere, and the
   * boards it would belong to are going. So every copy this browser holds for
   * the account is discarded, and the browser leaves for the page that says
   * when the erasure runs. `replace`, so Back does not return to a dead board.
   */
  const deleteAccount = useCallback(
    async (input: DeletionInput) => {
      deletingAccountRef.current = true;
      let purgeAfter: string;
      try {
        ({ purgeAfter } = await requestAccountDeletion(authToken, input));
      } catch (error) {
        deletingAccountRef.current = false;
        throw error;
      }
      try {
        await purgeCache();
      } catch (err) {
        console.error('Failed to discard the cached board after deleting the account:', err);
      }
      if (userId) await forgetOfflineCopies(userId);
      clearStoredAuthTokens();
      forgetAccountHere();
      window.location.replace(accountDeletedUrl(purgeAfter));
    },
    [authToken, purgeCache, userId],
  );

  // Suspended while disconnected: a frozen cursor from a socket that has gone
  // away is worse than no cursor.
  const activity = useIdleDetector(awareness !== null);
  const presenceTheme = resolvedTheme === 'dark' ? 'dark' : 'light';

  // One channel per connection. A reconnect issues a fresh transport, so the
  // channel is rebuilt with it rather than being patched in place.
  const [channel, setChannel] = useState<PresenceChannel | null>(null);
  /** The frame whose name is open for editing, if any. */
  const [renamingFrameId, setRenamingFrameId] = useState<string | null>(null);
  /** A box being dragged out with the embed tool, in world units. */
  const [embedDraft, setEmbedDraft] = useState<{ from: Point; to: Point } | null>(null);
  const embedDraftRef = useRef<{ from: Point; to: Point } | null>(null);
  /**
   * The link field, while it is open: beside a box just placed with the embed
   * tool, or beside an embed whose link is being changed.
   */
  const [embedPlacement, setEmbedPlacement] = useState<
    { readonly box: PlacedBox } | { readonly editingId: string } | null
  >(null);
  /** The embed whose page takes presses, if one does; every other one lets them through. */
  const [activeEmbedId, setActiveEmbedId] = useState<string | null>(null);
  /** The embed whose middle the pointer is over, which shows how to use it. */
  const [hoveredEmbedId, setHoveredEmbedId] = useState<string | null>(null);
  /** The point handle under the pointer, if any — see `drawPointHandles`. */
  const [hoveredHandleId, setHoveredHandleId] = useState<string | null>(null);
  /** What the select tool's pointer says it would do: resize or move. */
  const [selectCursor, setSelectCursor] = useState<string | null>(null);
  useEffect(() => {
    if (!awareness) {
      setChannel(null);
      return;
    }
    const next = new PresenceChannel(awareness);
    setChannel(next);
    return () => {
      next.dispose();
      setChannel(null);
    };
  }, [awareness]);

  const actorRef = useActorRef(toolMachine);

  const activeTool = useSelector(actorRef, (s) => s.context.activeTool);
  // Counted when it changes, not as a board opens on the default tool.
  const toolTracked = useRef(false);
  useEffect(() => {
    if (toolTracked.current) track('tool_selected', { tool: activeTool });
    toolTracked.current = true;
  }, [activeTool]);
  const isPanning = useSelector(actorRef, (s) => s.matches('panning'));
  const newElement = useSelector(actorRef, (s) => s.context.newElement);
  const textEditingAt = useSelector(actorRef, (s) => s.context.textEditingAt);
  const editingTextShapeId = useSelector(actorRef, (s) => s.context.editingTextShapeId);
  const editingTextShape = editingTextShapeId
    ? shapes.find((s) => s.id === editingTextShapeId)
    : undefined;
  // Three kinds of shape can be open for typing, and they keep their words in
  // different places: a text shape is its text, an arrow carries a label, and
  // a box, an ellipse or a diamond has words written inside it.
  const editingText = editingTextShape && isText(editingTextShape) ? editingTextShape : null;
  const editingArrow = editingTextShape && isArrow(editingTextShape) ? editingTextShape : null;
  // A topic keeps its words as a text shape does, in a box its map places.
  const editingTopic = editingTextShape && isTopic(editingTextShape) ? editingTextShape : null;
  // A note keeps its words as well, in the room its paper gives them.
  const editingNote = editingTextShape && isNote(editingTextShape) ? editingTextShape : null;
  const editingContainer =
    editingTextShape && isTextContainer(editingTextShape) ? editingTextShape : null;
  const editingTextInitialValue =
    editingText?.text ??
    editingTopic?.text ??
    editingNote?.text ??
    (editingArrow
      ? arrowLabelOf(editingArrow)
      : editingContainer
        ? shapeTextOf(editingContainer)
        : undefined);
  // Bump a key whenever a new text-editing session starts (a new textEditingAt
  // reference), so <TextEditor> remounts with blank state instead of reusing
  // the previous instance — commit/re-entry into editingText happens within
  // one batched update, so textEditingAt never passes through null in between.
  const textEditingKeyRef = useRef(0);
  // What is in the overlay right now, mirrored out of it so collaborators can
  // be shown it. The overlay stays the owner of the value; this is a copy that
  // exists only to be published.
  const [liveText, setLiveText] = useState('');
  /**
   * A topic being dragged to a new place in its map: where the pointer is,
   * where on the topic it took hold, and where it would land if let go now.
   * The map is drawn as if it already had, so the drop is seen before it is
   * made. Mirrored in a ref for the release, which reads it after the render.
   */
  const [topicDrag, setTopicDrag] = useState<{
    readonly id: string;
    readonly point: Point;
    readonly grab: Point;
    readonly drop: TopicDrop | null;
  } | null>(null);
  const topicDragRef = useRef<{ id: string; grab: Point; drop: TopicDrop | null } | null>(null);
  const prevTextEditingAtRef = useRef(textEditingAt);
  if (textEditingAt !== prevTextEditingAtRef.current) {
    if (textEditingAt) textEditingKeyRef.current += 1;
    prevTextEditingAtRef.current = textEditingAt;
  }
  const camera = useSelector(actorRef, (s) => s.context.camera);
  // A paste left waiting for its keystroke was aimed at a spot in this view.
  // Once the view has moved, that spot may be anywhere — off the screen as
  // likely as not.
  useEffect(() => {
    pasteTargetRef.current = null;
  }, [camera]);
  const restoreCamera = useCallback(
    (next: Camera) => actorRef.send({ type: 'SET_CAMERA', camera: next }),
    [actorRef],
  );
  // Reopen the board looking where it was left, rather than at the origin.
  const restoredViewRef = useCameraPersistence(boardId, camera, restoreCamera);
  const isSpacePressed = useSelector(actorRef, (s) => s.context.isSpacePressed);
  const selectedIds = useSelector(actorRef, (s) => s.context.selectedIds);
  const isIdle = useSelector(actorRef, (s) => s.matches('idle'));
  /**
   * What is locked — by its own flag, a locked frame around it, or for an
   * arrow a locked shape it is attached to — and the board without it, for
   * the gestures that pass over locked shapes: a click, a marquee, the eraser.
   */
  const lockedIds = useMemo(() => lockedShapeIds(shapes), [shapes]);
  /**
   * What is hidden — by its own flag or a hidden frame around it — and the
   * board without it: what is drawn, measured, snapped to and searched.
   */
  const hiddenIds = useMemo(() => hiddenShapeIds(shapes), [shapes]);
  const shownShapes = useMemo(() => visibleShapes(shapes), [shapes]);
  /** What a click, a marquee or the eraser can take: shown, and not locked. */
  const pickableShapes = useMemo(
    () => withoutLocked(shownShapes, lockedIds),
    [shownShapes, lockedIds],
  );
  /** The selection less what is locked: what an edit can actually change. */
  const editableIds = useMemo(
    () =>
      withoutLocked(
        selectedIds.map((id) => ({ id })),
        lockedIds,
      ).map(({ id }) => id),
    [selectedIds, lockedIds],
  );
  /** Something is selected and all of it is locked — picked out by a right-click. */
  const selectionLocked = selectedIds.length > 0 && editableIds.length === 0;
  const canFlip = useMemo(
    () => !readOnly && isIdle && canFlipSelection(editableIds, shapes),
    [readOnly, isIdle, editableIds, shapes],
  );
  const marquee = useSelector(actorRef, (s) => s.context.marquee);
  const itemStyle = useSelector(actorRef, (s) => s.context.itemStyle);
  const erasePending = useSelector(actorRef, (s) => s.context.erasePending);
  /**
   * The gestures that can carry the board along with them: the four that reach
   * for somewhere, rather than the ones that put something down where you are.
   *
   * Drawing is left out on purpose. A shape being sized from the pointer would
   * grow for as long as the board scrolled, and a freehand stroke would keep
   * laying down points in a line you were not drawing.
   */
  const isReachingGesture = useSelector(
    actorRef,
    (s) =>
      s.matches('draggingSelection') ||
      s.matches('resizingSelection') ||
      s.matches('draggingVertex') ||
      s.matches('marqueeSelecting'),
  );

  // --- presence -----------------------------------------------------------
  // Placed after the camera exists: following needs to read and write it, and
  // publishing our own viewport needs its current value.
  const screen = useMemo(() => ({ width, height }), [width, height]);
  // A phone-sized canvas gathers the chrome along its top and bottom edges;
  // anything larger keeps the desktop layout untouched.
  const phone = isPhoneCanvas(width, height);

  // The welcome over an empty board, and the line over the dock on moving
  // around it. The welcome waits for the board to load, so one with content
  // never flashes it, and leaves for good once anything is put on the board.
  const hadContent = useHadContent(boardId, shapes.length > 0 || comments.threads.length > 0);
  const showWelcome = shouldShowWelcome({
    ready: boardHydrated && !waitingForBoard,
    hadContent,
    activeTool,
    chromeHidden,
    readOnly,
    editingText: textEditingAt !== null || editingTextShapeId !== null,
  });
  // How to fork an arrow, while drawing arrows on a board that has some.
  const showBranchHint = useMemo(
    () => !phone && !chromeHidden && activeTool === 'arrow' && shapes.some(isArrow),
    [phone, chromeHidden, activeTool, shapes],
  );
  const showPanningHint = shouldShowPanningHint({
    phone,
    chromeHidden,
    activeTool,
    selectedCount: selectedIds.length,
  });

  // The drawer's Library row counts what is in it before it is opened.
  const { load: loadLibrary } = library;
  useEffect(() => {
    if (phone) loadLibrary();
  }, [phone, loadLibrary]);
  // Settings ▸ Appearance: the accent over the theme's blue, and whether
  // sheets and pages slide in.
  const accent = useAccent();
  const reduceMotion = useReduceMotion();

  const cameraRef = useRef(camera);
  cameraRef.current = camera;

  /**
   * Moves the camera to `next` over a moment, on the menus' curve, rather
   * than in one jump — for the board making room by itself, so the move can be followed
   * by eye. Instant for whoever asked for less motion. Stops the moment
   * anything else moves the camera: a finger on the board wins.
   */
  const glideFrame = useRef(0);
  const glideCamera = useCallback(
    (next: Camera) => {
      cancelAnimationFrame(glideFrame.current);
      const from = cameraRef.current;
      const still = reduceMotion || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      if (still) {
        actorRef.send({ type: 'SET_CAMERA', camera: next });
        return;
      }
      const start = performance.now();
      const same = (a: Camera, b: Camera) =>
        Math.abs(a.x - b.x) < 0.01 &&
        Math.abs(a.y - b.y) < 0.01 &&
        Math.abs(a.zoom - b.zoom) < 1e-6;
      // What the camera may be between frames: the step sent last, or the one
      // before it while the board has yet to draw. Anything else is a person.
      let before = from;
      let sent = from;
      const step = (now: number) => {
        const current = cameraRef.current;
        if (!same(current, sent) && !same(current, before)) return;
        const t = Math.min(1, (now - start) / CAMERA_GLIDE_MS);
        const ease = liquidEase(t);
        const camera =
          t < 1
            ? {
                x: from.x + (next.x - from.x) * ease,
                y: from.y + (next.y - from.y) * ease,
                zoom: from.zoom + (next.zoom - from.zoom) * ease,
              }
            : next;
        before = sent;
        sent = camera;
        actorRef.send({ type: 'SET_CAMERA', camera });
        if (t < 1) glideFrame.current = requestAnimationFrame(step);
      };
      glideFrame.current = requestAnimationFrame(step);
    },
    [actorRef, reduceMotion],
  );
  useEffect(() => () => cancelAnimationFrame(glideFrame.current), []);

  /**
   * A zoom by a whole step — a wheel notch, the + and − buttons, the keys —
   * eases to its new scale instead of jumping there, about the same point.
   * Steps taken while one is still easing add up: the board heads for where
   * all of them together lead, so a run of notches is one smooth zoom.
   *
   * Eased in scale's own terms (its logarithm), so zooming out by half takes
   * as long as zooming in by double. It lets go if anything else moves the
   * zoom meanwhile, as a glide does.
   */
  const zoomEaseRef = useRef<{
    target: number;
    anchor: Point;
    sent: number;
    frame: number;
    last: number;
  } | null>(null);
  const stopSmoothZoom = useCallback(() => {
    cancelAnimationFrame(zoomEaseRef.current?.frame ?? 0);
    zoomEaseRef.current = null;
  }, []);
  const stepSmoothZoom = useCallback(
    (now: number) => {
      const ease = zoomEaseRef.current;
      if (!ease) return;
      const zoom = actorRef.getSnapshot().context.camera.zoom;
      if (Math.abs(zoom - ease.sent) > 1e-9) {
        zoomEaseRef.current = null;
        return;
      }
      const dt = Math.min(now - ease.last, 50);
      ease.last = now;
      const from = Math.log(zoom);
      const to = Math.log(ease.target);
      let next = to + (from - to) * Math.exp(-dt / ZOOM_EASE_MS);
      const done = Math.abs(next - to) < 0.0005;
      if (done) next = to;
      actorRef.send({ type: 'ZOOM_BY', delta: Math.exp(next - from), anchor: ease.anchor });
      ease.sent = actorRef.getSnapshot().context.camera.zoom;
      if (done) {
        zoomEaseRef.current = null;
        return;
      }
      ease.frame = requestAnimationFrame(stepSmoothZoom);
    },
    [actorRef],
  );
  const zoomSmoothly = useCallback(
    (delta: number, anchor: Point) => {
      const still = reduceMotion || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      if (still) {
        stopSmoothZoom();
        actorRef.send({ type: 'ZOOM_BY', delta, anchor });
        return;
      }
      // A step taken mid-glide takes over from the glide.
      cancelAnimationFrame(glideFrame.current);
      const zoom = actorRef.getSnapshot().context.camera.zoom;
      const ease = zoomEaseRef.current;
      const from = ease ? ease.target : zoom;
      const target = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, from * delta));
      if (ease) {
        ease.target = target;
        ease.anchor = anchor;
        return;
      }
      if (target === zoom) return;
      zoomEaseRef.current = {
        target,
        anchor,
        sent: zoom,
        last: performance.now(),
        frame: requestAnimationFrame(stepSmoothZoom),
      };
    },
    [actorRef, reduceMotion, stopSmoothZoom, stepSmoothZoom],
  );
  useEffect(() => stopSmoothZoom, [stopSmoothZoom]);

  const follow = useFollowMode({
    channel,
    selfUserId: user?.id ?? null,
    screen,
    getCamera: () => cameraRef.current,
    setCamera: (next) => actorRef.send({ type: 'SET_CAMERA', camera: next }),
  });

  const {
    setCursor,
    setSelection,
    setLasering,
    setDraft,
    setTyping,
    setPresenting: publishPresenting,
    setWatching: publishWatching,
    setRemote: publishRemote,
  } = useSelfPresence({
    channel,
    user,
    cursorColor,
    avatarVersion: publishedAvatar,
    username: ownUsername,
    activity,
    camera,
    screen,
    following: follow.following,
  });

  const getBoardShapes = useCallback(() => doc.getShapes(), [doc]);
  const sayNothingToPlay = useCallback(() => showToast(t('flow.nothingToPlay')), [showToast, t]);
  const panForFlow = useCallback(
    (dx: number, dy: number) => {
      follow.notifyUserCameraInput();
      actorRef.send({ type: 'PAN_BY', dx, dy });
    },
    [actorRef, follow],
  );
  /**
   * A flow playing on the board, over the editor as it is: see flow/useFlowMode.
   * Presses on the board are the flow's while it plays; everything around the
   * board works as it always does.
   */
  const flow = useFlowMode({
    shapes,
    getShapes: getBoardShapes,
    zoom: camera.zoom,
    reduceMotion,
    onNothingToPlay: sayNothingToPlay,
    onPan: panForFlow,
  });
  const flowOn = flow.on;
  const exitFlow = flow.exit;
  // The load test's settings for each box, kept on the board for everyone.
  const flowSettings = useMemo(
    () => new FlowSettingsStore(doc.yDoc, () => !doc.isReadOnly()),
    [doc],
  );
  const flowOverrides = useSyncExternalStore(
    flowSettings.subscribe,
    flowSettings.get,
    flowSettings.get,
  );
  const loadTest = useLoadTest({
    on: flowOn && flow.loadTest,
    graph: flow.graph,
    shapesById: flow.shapesById,
    overrides: flowOverrides,
    broken: flow.broken,
    kept: flow.kept,
    faults: flow.faults,
    playing: flow.playing,
    speed: flow.speed,
    traffic: flow.traffic,
  });
  const loadRunning = flowOn && flow.loadTest;
  // The board's saved scenarios, kept on it for everyone like the settings.
  const flowScenarios = useMemo(
    () => new FlowScenariosStore(doc.yDoc, () => !doc.isReadOnly()),
    [doc],
  );
  const scenarios = useScenarios({
    store: flowScenarios,
    on: loadRunning,
    model: loadTest.model,
    graph: flow.graph,
    setup: flow.setup,
    apply: flow.applySetup,
  });
  // The AI's explanation of the results, kept while the load test runs.
  const { locale } = useI18n();
  const askToSignUpForAi = useCallback(() => setSignUpReason('ai'), []);
  const explain = useExplain({
    on: loadRunning,
    boardId,
    token: authToken,
    signedIn: accountHere,
    onNeedAccount: askToSignUpForAi,
    locale,
    t,
    designed: loadTest.designed,
    tried: loadTest.tried,
    graph: flow.graph,
    shapesById: flow.shapesById,
    overrides: flowOverrides,
    store: loadTest.store,
    traffic: flow.traffic,
    faults: flow.faults,
    broken: flow.broken,
    onApply: (fix) => flowSettings.set(fix.shapeId, { [fix.setting]: fix.value }),
  });
  const scenarioRunning =
    scenarios.running && !scenarios.changed
      ? (scenarios.list.find((each) => each.id === scenarios.running?.id)?.name ?? null)
      : null;
  // The load test's results as text, said with a toast, which asks nothing
  // and goes by itself.
  const copyFlowResults = useCallback(
    (text: string) => {
      navigator.clipboard.writeText(text).then(
        () => showToast(t('flow.results.copied')),
        () => showToast(t('flow.results.copyFailed')),
      );
    },
    [showToast, t],
  );
  // Where the flow's bar stands, for the panels beside it and the way back
  // to content under it to keep clear of, however wide it has grown.
  const [flowPlace, setFlowPlace] = useState<FlowBarPlace | null>(null);
  const { stepBy: stepFlow } = flow;
  const stepFlowBy = useCallback(
    (dx: number) => {
      if (dx !== 0) stepFlow(dx < 0 ? -1 : 1);
    },
    [stepFlow],
  );
  // The pointer is still shown to everyone else while a flow plays.
  const handleFlowHover = useCallback(
    (point: Point | null) => {
      setCursor(point);
      flow.hover(point);
    },
    [setCursor, flow],
  );

  // Memoized because the hook resubscribes whenever this changes, and a fresh
  // object every render would have it do so on every render.
  // Your own row reads from the token like everyone else's does, so the name
  // beside your avatar is the one collaborators have.
  const rosterSelf = useMemo(
    () =>
      user
        ? {
            id: user.id,
            name: user.name,
            color: cursorColor,
            avatarVersion: publishedAvatar,
            username: ownUsername,
          }
        : null,
    [user, cursorColor, publishedAvatar, ownUsername],
  );

  const { peersRef, subscribe, roster } = usePeerPresence({
    channel,
    self: rosterSelf,
    selfActivity: activity,
    boardId: local ? null : boardId,
  });
  const [shareLive, setShareLive] = useShareLive(boardId);
  const peerTyping = usePeerTyping(peersRef, subscribe);

  // Peers' trails are rebuilt from the cursor stream on their presence record,
  // so this reads the same roster the cursor layer does.
  const laser = useLaserTrails({
    peersRef,
    subscribe,
    userId,
    cursorColor,
    theme: presenceTheme,
  });

  const followedPeer = follow.following
    ? roster.find((entry) => entry.userId === follow.following)
    : undefined;

  /**
   * Who is on the board, as a value that changes only when the set does.
   *
   * The roster is rebuilt for an activity change as well as an arrival, and
   * sorted because its order follows whichever socket spoke first. What the
   * share card wants to hear about is somebody new, not somebody going idle.
   */
  const presenceKey = useMemo(
    () =>
      roster
        .map((entry) => entry.userId)
        .sort()
        .join(','),
    [roster],
  );

  /**
   * Your pointer takes your presence colour only while somebody else is on the
   * board, where it means something: the arrow on your screen is then the one
   * they see. Alone, a coloured pointer is just an unexplained colour, so the
   * theme's own black-on-light / white-on-dark default stands.
   *
   * `undefined` deliberately, rather than a neutral colour computed here — it
   * leaves --cursor-select unset so the value in cursors.css applies, and that
   * one already follows the theme.
   */
  const collaborating = roster.some((entry) => !entry.isSelf);
  const pointerCursor = useMemo(
    () =>
      collaborating && userId
        ? pointerCursorValue(presenceColorFor(userId, presenceTheme, cursorColor))
        : undefined,
    [collaborating, userId, presenceTheme, cursorColor],
  );

  /**
   * A shape's words as they will be once typed: what is in the overlay, set in
   * the shape's own font — or, the first time it is given words, in the font
   * the panel is showing, which is the one the commit writes.
   */
  const withTypedWords = useCallback(
    (shape: TextContainerShape, label: string): TextContainerShape => ({
      ...shape,
      label,
      ...(shape.fontFamily === undefined && { fontFamily: itemStyle.fontFamily }),
      ...(shape.fontSize === undefined && { fontSize: itemStyle.fontSize }),
    }),
    [itemStyle.fontFamily, itemStyle.fontSize],
  );

  // --- tables --------------------------------------------------------------
  const settleArrowsOn = useCallback(
    (id: string) => settleBoundArrowsInDocument(doc, new Set([id])),
    [doc],
  );
  // Asked for by the table being worked on, which is always the one selected.
  const removeTable = useCallback(() => actorRef.send({ type: 'DELETE_SELECTED' }), [actorRef]);
  const cells = useTableCells({
    doc,
    shapes,
    selectedIds,
    enabled: activeTool === 'select' && !readOnly && !viewMode && !presenting && !flowOn,
    lockedIds,
    onRemoveTable: removeTable,
    settleArrows: settleArrowsOn,
    genId,
  });
  const {
    cell: pickedCell,
    typing: cellTyping,
    change: changeTable,
    select: selectCell,
    edit: editCell,
    commit: commitCell,
  } = cells;
  const workedTableId = cells.table?.id;
  const typedTableId = cellTyping?.tableId;
  const typedCell = cellTyping?.cell;
  const editingCell = useMemo(
    () =>
      typedTableId !== undefined && typedCell !== undefined
        ? { tableId: typedTableId, cell: typedCell }
        : undefined,
    [typedTableId, typedCell],
  );

  // Whatever is open in the overlay is not also painted underneath it. An
  // arrow or a shape is more than its words, though: it keeps being drawn, and
  // carries what is being typed rather than what was last committed — so the
  // gap in an arrow grows under the words as they are written, and a shape
  // grows to hold them.
  const boardShapes = shapes;
  const shapesForRender = useMemo(() => {
    // Everyone else's words in progress first, so what this client does on
    // top of them — typing, dragging a topic — is drawn over the latest.
    const others = withPeerTyping(boardShapes, peerTyping, editingTextShapeId);
    // A table holds what is being typed into it, so its row grows as it goes in.
    const shapes = cellTyping
      ? others.map((shape) =>
          shape.id === cellTyping.tableId && isTable(shape)
            ? withTableCellText(shape, cellTyping.rowId, cellTyping.columnId, cellTyping.text)
            : shape,
        )
      : others;
    if (topicDrag) {
      // The map as it would be with the topic let go here, and a faint copy
      // of the topic under the pointer, carried along by it.
      const dragged = shapes.find((shape) => shape.id === topicDrag.id);
      const preview = topicDrag.drop
        ? layoutMindMaps(withTopicDropped(shapes, topicDrag.id, topicDrag.drop))
        : shapes;
      if (!dragged || !isTopic(dragged)) return preview;
      const carried: TopicShape = {
        ...dragged,
        id: `${dragged.id}:carried`,
        x: topicDrag.point.x - topicDrag.grab.x,
        y: topicDrag.point.y - topicDrag.grab.y,
        parentId: null,
        collapsed: false,
        opacity: Math.round(dragged.opacity * 0.45),
      };
      return [...preview, carried];
    }
    // A note, a table or a shape being typed in grows as the words go in, here or on
    // someone else's screen, and the arrows attached to it keep meeting its edge.
    const typedNotes = new Set(
      [
        ...peerTyping.keys(),
        ...(editingTextShapeId ? [editingTextShapeId] : []),
        ...(cellTyping ? [cellTyping.tableId] : []),
      ].filter((id) =>
        boardShapes.some(
          (shape) =>
            shape.id === id &&
            (isNote(shape) || isTable(shape) || isTextContainer(shape) || isBlock(shape, 'code')),
        ),
      ),
    );
    if (!editingTextShapeId) return withArrowsFollowing(shapes, typedNotes);
    // A topic stays on the board, holding what is being typed, and its map
    // makes room around it keystroke by keystroke.
    if (shapes.some((shape) => shape.id === editingTextShapeId && isTopic(shape))) {
      return withTopicBeingTyped(shapes, editingTextShapeId, liveText);
    }
    const typed = shapes.flatMap((shape) => {
      if (shape.id !== editingTextShapeId) return [shape];
      // A note stays too, holding what is being typed, so its words are
      // fitted and its paper grows as they go in.
      if (isNote(shape)) return [{ ...shape, text: liveText }];
      if (isArrow(shape)) return [{ ...shape, label: liveText }];
      // Code goes on being drawn as it is typed. A quote keeps its bar, as
      // tall as the words, which are the overlay's until they are done.
      if (isBlock(shape, 'code')) return [{ ...shape, text: liveText }];
      if (isBlock(shape, 'quote')) return [{ ...shape, text: liveText.replace(/[^\n]/g, '') }];
      if (isTextContainer(shape)) return [fitShapeToText(withTypedWords(shape, liveText))];
      return [];
    });
    return withArrowsFollowing(typed, typedNotes);
  }, [
    boardShapes,
    peerTyping,
    editingTextShapeId,
    liveText,
    topicDrag,
    withTypedWords,
    cellTyping,
  ]);

  // An arrow with its label open shows no selection chrome. The outline traces
  // the line, so it would run straight through the gap the caret is standing
  // in and put the whole of it back. Only what the layer paints: the selection
  // itself is untouched, so the panel still answers for the arrow and it is
  // still what a delete would take. Nor does a quote, which is only its bar
  // on the board while its words are being typed over it.
  const typedOverId =
    editingArrow?.id ??
    (editingTextShape && isBlock(editingTextShape, 'quote') ? editingTextShape.id : undefined);
  const selectedIdsForRender = useMemo(
    () => (typedOverId ? selectedIds.filter((id) => id !== typedOverId) : selectedIds),
    [selectedIds, typedOverId],
  );

  /**
   * Put a topic's words in, as the overlay hands them over. Emptied out, a
   * topic with nothing branching from it goes — it was only ever a box to
   * type into — and one that still holds a branch keeps the words it had.
   *
   * Answers whether the topic is still on the board.
   */
  const settleTopicText = useCallback(
    (topic: TopicShape, text: string): boolean => {
      const current = doc.getShapes();
      if (text.trim() === '') {
        if (hasBranches(current, topic.id)) return true;
        doc.deleteShapes([topic.id]);
        return false;
      }
      if (text !== topic.text) doc.updateShape(topic.id, topicTextPatch(current, topic, text));
      return true;
    },
    [doc],
  );

  /** Select a topic and open its words for typing. */
  const editTopic = useCallback(
    (topicId: string) => {
      const topic = doc.getShapes().find((shape) => shape.id === topicId);
      if (!topic || !isTopic(topic)) return;
      actorRef.send({ type: 'SELECT_ALL', shapeIds: [topicId] });
      actorRef.send({
        type: 'EDIT_TEXT_SHAPE',
        shapeId: topicId,
        position: topicCentre(topic),
        existingText: topic.text,
      });
    },
    [actorRef, doc],
  );

  /** Select a note and open its words for typing. */
  const editNote = useCallback(
    (noteId: string) => {
      const note = doc.getShapes().find((shape) => shape.id === noteId);
      if (!note || !isNote(note)) return;
      actorRef.send({ type: 'SELECT_ALL', shapeIds: [noteId] });
      actorRef.send({
        type: 'EDIT_TEXT_SHAPE',
        shapeId: noteId,
        position: { x: note.x, y: note.y },
        existingText: note.text,
      });
    },
    [actorRef, doc],
  );

  /**
   * Open the note on `side` of a note for typing: the one already standing
   * there, or a blank one put there — the same size and style, signed by
   * whoever put it down, and one undo step. The view follows along if it has
   * to. Answers whether there was a note to open: a locked one in the way is
   * left alone, and nothing is put on top of it.
   */
  const openNoteBeside = useCallback(
    (noteId: string, side: NoteSide): boolean => {
      if (readOnly) return false;
      const current = doc.getShapes();
      const from = current.find((shape) => shape.id === noteId);
      if (!from || !isNote(from)) return false;
      const beside = noteBeside(from, side, visibleShapes(current), genId(), noteAuthorRef.current);
      let next: NoteShape;
      if ('existing' in beside) {
        if (lockedShapeIds(current).has(beside.existing.id)) return false;
        next = beside.existing;
      } else {
        const frameId = frameForShape(
          beside.created,
          joinableFrames(current, lockedShapeIds(current)),
        );
        next = frameId ? { ...beside.created, frameId } : beside.created;
        doc.breakUndoGroup();
        doc.addShape(next);
        doc.breakUndoGroup();
      }
      const view = actorRef.getSnapshot().context.camera;
      const shown = cameraShowing(noteBounds(next), view, { width, height }, 16);
      if (shown !== view) actorRef.send({ type: 'SET_CAMERA', camera: shown });
      editNote(next.id);
      return true;
    },
    [actorRef, doc, editNote, readOnly, width, height],
  );

  /** Tab or Ctrl/Cmd+Enter in a note's overlay: keep its words, go on to the next. */
  const handleNoteNext = useCallback(
    (text: string, side: NoteSide): boolean => {
      const editingId = actorRef.getSnapshot().context.editingTextShapeId;
      const note = doc.getShapes().find((shape) => shape.id === editingId);
      if (!note || !isNote(note)) return false;
      if (text !== note.text) {
        doc.updateShape(note.id, { text });
        settleBoundArrowsInDocument(doc, new Set([note.id]));
      }
      return openNoteBeside(note.id, side);
    },
    [actorRef, doc, openNoteBeside],
  );

  /**
   * Grow a map from a topic, and open the new one for typing: Tab for a topic
   * under it, Enter for one beside it. The new topic is on the board from the
   * start, so everyone sees the map make room for it as it is named.
   *
   * Answers whether there was a topic to grow from.
   */
  const growMindMap = useCallback(
    (topicId: string, growth: TopicGrowth, side?: 'left' | 'right'): boolean => {
      if (readOnly) return false;
      const current = doc.getShapes();
      const grown = grownTopic(current, topicId, growth, genId(), side);
      if (!grown) return false;
      doc.breakUndoGroup();
      // A topic added under a folded one opens it, or it would be added out
      // of sight.
      const parent = current.find((shape) => shape.id === grown.parentId);
      doc.batch(() => {
        if (parent && isTopic(parent) && parent.collapsed === true) {
          doc.updateShape(parent.id, { collapsed: false });
        }
        doc.addShape(grown);
      });
      editTopic(grown.id);
      return true;
    },
    [doc, editTopic, readOnly],
  );

  /**
   * A new map, its centre put down where the tool was pressed and opened for
   * its name. The tool goes back to select, unless the lock holds it.
   */
  const startMindMap = useCallback(
    (point: Point) => {
      const {
        itemStyle: style,
        camera: view,
        dynamicSize,
        toolLocked,
      } = actorRef.getSnapshot().context;
      const root = mindMapRootAt(point, style, newShapeScale(view, dynamicSize), genId());
      doc.breakUndoGroup();
      doc.addShape(root);
      if (!toolLocked) actorRef.send({ type: 'SELECT_TOOL', tool: 'select' });
      editTopic(root.id);
    },
    [actorRef, doc, editTopic],
  );

  /**
   * Tab or Enter on the board, with one topic selected: grow its map from it.
   * Answers whether it did, so the keys keep their usual jobs everywhere else.
   */
  const handleGrowSelectedTopic = useCallback(
    (growth: TopicGrowth): boolean => {
      if (selectedIds.length !== 1 || viewMode || readOnly) return false;
      const only = shapes.find((shape) => shape.id === selectedIds[0]);
      if (!only || lockedIds.has(only.id)) return false;
      // Enter on a note opens its words, as a double press does.
      if (isNote(only)) {
        if (growth !== 'sibling') return false;
        editNote(only.id);
        return true;
      }
      if (!isTopic(only)) return false;
      return growMindMap(only.id, growth);
    },
    [selectedIds, shapes, lockedIds, viewMode, readOnly, growMindMap, editNote],
  );

  /** Enter or Tab in a topic's overlay: keep what was typed, then grow from it. */
  const handleTopicKey = useCallback(
    (growth: TopicGrowth) => (text: string) => {
      const editingId = actorRef.getSnapshot().context.editingTextShapeId;
      const topic = doc.getShapes().find((shape) => shape.id === editingId);
      if (!topic || !isTopic(topic)) return;
      if (!settleTopicText(topic, text)) {
        // Left empty, so it is gone: the key ends typing rather than grow
        // from a topic that is no longer there.
        actorRef.send({ type: 'COMMIT_TEXT', text });
        return;
      }
      if (!growMindMap(topic.id, growth)) actorRef.send({ type: 'COMMIT_TEXT', text });
    },
    [actorRef, doc, settleTopicText, growMindMap],
  );
  const handleTopicEnter = useMemo(() => handleTopicKey('sibling'), [handleTopicKey]);
  const handleTopicTab = useMemo(() => handleTopicKey('child'), [handleTopicKey]);

  const showImageNotice = useCallback(
    (body: string) => setNotice({ title: translate('tools.image'), body }),
    [],
  );

  const images = useBoardImages({
    boardId,
    doc,
    shapes,
    token: authToken,
    canEdit: !readOnly,
    local,
    onError: showImageNotice,
  });
  const linkCards = useLinkCards({ doc, shapes, token: authToken, canEdit: !readOnly, local });
  const resolveImageDataUrls = images.resolveDataUrls;
  const resolveCardDataUrls = linkCards.resolveDataUrls;
  /**
   * Every picture the board draws: its own images, and the ones link cards
   * show. Keyed apart — a board image by its content hash, a card's picture
   * by a hash and an extension — so the two never answer for each other.
   */
  const boardPictures = useMemo(
    () => ({
      cache: {
        get: (id: string) => images.cache.get(id) ?? linkCards.images.get(id),
      } satisfies ImageSource,
      resolveDataUrls: async (subject: readonly Shape[]) =>
        new Map([
          ...(await resolveImageDataUrls(subject)),
          ...(await resolveCardDataUrls(subject)),
        ]),
    }),
    // The parts, not the hook's result, which is a new object every render.
    [images.cache, resolveImageDataUrls, linkCards.images, resolveCardDataUrls],
  );
  const pictureRevision = images.revision + linkCards.revision;
  const fontRevision = useBoardFonts(shapes);

  /** This board as Export all boards reads it: live, not as last saved. */
  const exportOpenBoard = useMemo(
    () => ({ id: boardId, shapes: () => doc.getShapes() }),
    [boardId, doc],
  );

  /** World-space centre of the viewport — where a picked image lands. */
  const viewportCentre = useCallback(
    () => ({
      x: camera.x + width / 2 / camera.zoom,
      y: camera.y + height / 2 / camera.zoom,
    }),
    [camera, width, height],
  );

  const handleInsertImages = useCallback(
    (files: readonly File[], at?: Point) => {
      void images.insertFiles(files, at ?? viewportCentre());
    },
    [images, viewportCentre],
  );

  /**
   * Choosing the image tool is the whole gesture — the picker opens straight
   * away and there is nothing to draw afterwards, so the toolbar hands back to
   * select rather than leaving a tool armed that does nothing on the canvas.
   */
  const handlePickImage = useCallback(() => {
    // The toolbar already hides this for viewers, but the keyboard shortcut
    // doesn't — and opening a picker only to discard what it returns is worse
    // than the button doing nothing.
    if (readOnly) return;
    void (async () => {
      const centre = viewportCentre();
      try {
        const files = await pickImageFiles();
        if (files.length > 0) await images.insertFiles(files, centre);
      } catch {
        showImageNotice(translate('notices.fileUnopenable'));
      }
    })();
  }, [images, viewportCentre, showImageNotice, readOnly]);

  // The size grid the table tool opens, from its slot or its key.
  const [tableGridOpen, setTableGridOpen] = useState(false);
  const [insertOpen, setInsertOpen] = useState(false);
  /** The date whose calendar is open. */
  const [dayPickerId, setDayPickerId] = useState<string | null>(null);

  /**
   * Put something new on the board at `at`, or else in the middle of the view
   * and clear of what is there, with it selected and all of it in sight.
   */
  const placeInView = useCallback(
    <T extends Shape>(shape: T, scale: number, reach: number, at?: Point): T | null => {
      const { width: across, height: down } = shapeBounds(shape);
      const centre = at ?? viewportCentre();
      const board = doc.getShapes();
      // Lines and strokes reach across the board without filling it, and a
      // frame is there to be put in.
      const inTheWay = visibleShapes(board)
        .filter((other) => !isFrame(other) && !hasPointHandles(other) && other.kind !== 'freehand')
        .map(shapeBounds);
      const middle = {
        x: centre.x - across / 2,
        y: centre.y - down / 2,
        width: across,
        height: down,
      };
      // Pointed at, it goes there whatever it lands on.
      const free = at ? middle : clearOf(middle, inTheWay, scale);
      const [placed] = shapesCentredOn([shape], rectCentre(free), board);
      if (!placed) return null;
      doc.breakUndoGroup();
      doc.addShape(placed);
      doc.breakUndoGroup();
      // Whatever tool was in hand when it was picked, this is the select
      // tool's work from here.
      actorRef.send({ type: 'SELECT_TOOL', tool: 'select' });
      actorRef.send({ type: 'SELECT_ALL', shapeIds: [placed.id] });
      const next = cameraKeepingInView(free, camera, {
        left: reach + 8,
        top: 64 + reach,
        right: width - reach - 8,
        // Clear of the toolbar along the board's foot.
        bottom: height - 72 - reach,
      });
      if (next) actorRef.send({ type: 'SET_CAMERA', camera: next });
      return placed as T;
    },
    [doc, actorRef, viewportCentre, camera, width, height],
  );

  /**
   * Put a table on the board, in the middle of the view or below what is
   * already there: an empty one with its first cell open for typing, or one
   * holding `pasted` cells, with its middle on `at` when that is given.
   */
  const insertTable = useCallback(
    (size: TableSize, pasted?: { readonly cells: Cells; readonly at?: Point }) => {
      if (readOnly) return;
      const scale = newShapeScale(camera, preferences.values.dynamicSize);
      const empty = newTable(size, itemStyle, { scale, screenWidth: width, genId });
      const table = pasted ? withCellsFilled(empty, 0, 0, pasted.cells, genId) : empty;
      const placed = placeInView(table, scale, TABLE_HANDLES_REACH, pasted?.at);
      if (placed && !pasted) editCell(placed.id, 0, 0);
    },
    [readOnly, camera, width, itemStyle, preferences.values.dynamicSize, placeInView, editCell],
  );
  const insertBlock = (kind: InsertKind) => {
    if (readOnly) return;
    const scale = newShapeScale(camera, preferences.values.dynamicSize);
    const placed = placeInView(
      newInsert(kind, itemStyle, {
        id: genId(),
        scale,
        zoom: camera.zoom,
        screenWidth: width,
        locale,
      }),
      scale,
      8,
    );
    // Ready to be filled in: words to type, or a day to pick.
    if (placed && isText(placed)) startEditingWords(placed);
  };
  const insertTool: InsertToolProps = {
    open: insertOpen,
    onOpenChange: (open) => (open ? handleToolChange('insert') : setInsertOpen(false)),
    onPick: (kind) => {
      setInsertOpen(false);
      insertBlock(kind);
    },
  };
  const tableTool: TableToolProps = {
    open: tableGridOpen,
    onOpenChange: (open) => (open ? handleToolChange('table') : setTableGridOpen(false)),
    onPick: (size) => {
      setTableGridOpen(false);
      insertTable(size);
    },
  };

  /**
   * Put an embed of `url` on the board, with its middle on `at` or the middle
   * of the view, at the size its site's page is made for — and select it, so
   * it can be moved or opened straight away.
   */
  const insertEmbed = useCallback(
    (url: string, at?: Point) => {
      if (readOnly) return;
      const embed = resolveEmbed(url);
      if (!embed) return;
      const [placed] = shapesCentredOn(
        [
          createEmbed({
            id: genId(),
            x: 0,
            y: 0,
            width: embed.width,
            height: embed.height,
            url: embed.url,
          }),
        ],
        at ?? viewportCentre(),
        doc.getShapes(),
      );
      if (!placed) return;
      doc.addShape(placed);
      doc.breakUndoGroup();
      actorRef.send({ type: 'SELECT_ALL', shapeIds: [placed.id] });
    },
    [doc, actorRef, readOnly, viewportCentre],
  );

  /**
   * Put a link card for `url` on the board, centred on `at` or the middle of
   * the view, and select it. It shows its address straight away and fills in
   * once the page has been read (see useLinkCards).
   */
  const insertLinkCard = useCallback(
    (url: string, at?: Point) => {
      if (readOnly) return;
      const [placed] = shapesCentredOn(
        [createBookmark({ id: genId(), x: 0, y: 0, ...BOOKMARK_SIZE, url })],
        at ?? viewportCentre(),
        doc.getShapes(),
      );
      if (!placed) return;
      doc.addShape(placed);
      doc.breakUndoGroup();
      actorRef.send({ type: 'SELECT_ALL', shapeIds: [placed.id] });
    },
    [doc, actorRef, readOnly, viewportCentre],
  );

  /**
   * One shape, swapped for another of a different kind where it stands —
   * one undo step, and the new one selected in its place.
   */
  const replaceShape = useCallback(
    (from: Shape, to: Shape) => {
      doc.breakUndoGroup();
      doc.batch(() => {
        doc.deleteShapes([from.id]);
        doc.addShape(to);
      });
      doc.breakUndoGroup();
      actorRef.send({ type: 'SELECT_ALL', shapeIds: [to.id] });
    },
    [doc, actorRef],
  );

  const cancelEmbedPlacement = useCallback(() => {
    embedDraftRef.current = null;
    setEmbedDraft(null);
    setEmbedPlacement(null);
  }, []);
  /**
   * A link the field could not embed, put in the box as a card for its page
   * instead: as drawn, or at a card's own size where the box was a click.
   */
  const handleLinkCardFromField = useCallback(
    (url: string) => {
      const placement = embedPlacement;
      setEmbedPlacement(null);
      if (!placement || !('box' in placement) || readOnly) return;
      const { box } = placement;
      const width = box.clicked ? BOOKMARK_SIZE.width : Math.max(MIN_BOOKMARK_WIDTH, box.width);
      const height = box.clicked ? BOOKMARK_SIZE.height : Math.max(MIN_BOOKMARK_HEIGHT, box.height);
      const shape = createBookmark({
        id: genId(),
        x: box.x + box.width / 2 - width / 2,
        y: box.y + box.height / 2 - height / 2,
        width,
        height,
        url,
      });
      doc.breakUndoGroup();
      doc.addShape(shape);
      doc.breakUndoGroup();
      actorRef.send({ type: 'SELECT_ALL', shapeIds: [shape.id] });
    },
    [doc, actorRef, embedPlacement, readOnly],
  );
  /**
   * The link the field was given: a new embed in the box that was placed, or
   * a new page for the embed being edited, which keeps its box — whoever
   * sized it did so on purpose, and a different video is no reason to undo it.
   */
  const handleEmbedLink = useCallback(
    (url: string) => {
      const placement = embedPlacement;
      setEmbedPlacement(null);
      if (!placement || readOnly) return;
      if ('editingId' in placement) {
        doc.breakUndoGroup();
        // The old page's title and still go with it; the new page's are read in.
        doc.updateShape(placement.editingId, { url, title: '', poster: null } as Partial<Shape>);
        doc.breakUndoGroup();
        return;
      }
      const embed = resolveEmbed(url);
      if (!embed) return;
      // A click placed a video's size as a stand-in; the site's own size takes
      // its place, on the same middle. A box dragged out is kept as drawn.
      const { box } = placement;
      const width = box.clicked ? embed.width : box.width;
      const height = box.clicked ? embed.height : box.height;
      const shape = createEmbed({
        id: genId(),
        x: box.x + box.width / 2 - width / 2,
        y: box.y + box.height / 2 - height / 2,
        width,
        height,
        url: embed.url,
      });
      doc.breakUndoGroup();
      doc.addShape(shape);
      doc.breakUndoGroup();
      actorRef.send({ type: 'SELECT_ALL', shapeIds: [shape.id] });
    },
    [doc, actorRef, embedPlacement, readOnly],
  );

  // A topic's words sit in the middle of its box, which grows and moves as
  // they are typed, so the overlay follows the box as it is drawn.
  const typedTopic = editingTopic
    ? (shapesForRender.find((shape) => shape.id === editingTopic.id) as TopicShape | undefined)
    : undefined;
  const textEditorWorldPosition = typedTopic ? topicCentre(typedTopic) : textEditingAt;
  // The one topic selected, with nothing else going on: what the dots for
  // growing and folding it are put around.
  const selectedTopic = useMemo(() => {
    if (selectedIds.length !== 1 || !isIdle || readOnly || viewMode || topicDrag) return null;
    if (activeTool !== 'select' || lockedIds.has(selectedIds[0]!)) return null;
    const topic = shownShapes.find((shape) => shape.id === selectedIds[0]);
    if (!topic || !isTopic(topic)) return null;
    const forest = mindMapForest(shapes);
    const isRoot = withMindMapRoots([topic.id], shapes)[0] === topic.id;
    return {
      topic,
      isRoot,
      // A centre whose branches go both ways grows from either side.
      bothWays: isRoot && mindMapLayoutOf(topic, forest) === 'both',
      growth: topicGrowth(topic, forest),
      hasBranches: hasBranches(shapes, topic.id),
    };
  }, [
    selectedIds,
    isIdle,
    readOnly,
    viewMode,
    topicDrag,
    activeTool,
    lockedIds,
    shownShapes,
    shapes,
  ]);

  // The one note selected, with nothing else going on: what the dots for the
  // next note along are put around.
  const selectedNote = useMemo(() => {
    if (selectedIds.length !== 1 || !isIdle || readOnly || viewMode) return null;
    if (activeTool !== 'select' || lockedIds.has(selectedIds[0]!)) return null;
    const note = shownShapes.find((shape) => shape.id === selectedIds[0]);
    return note && isNote(note) ? note : null;
  }, [selectedIds, isIdle, readOnly, viewMode, activeTool, lockedIds, shownShapes]);

  // A note's words are typed where they will be drawn: over the room its
  // paper gives them, at the size it fits them to as they stand.
  const typedNote = editingNote
    ? (shapesForRender.find((shape) => shape.id === editingNote.id) as NoteShape | undefined)
    : undefined;
  const noteEditor = useMemo(() => {
    if (!typedNote || !textEditingAt) return null;
    const layout = noteLayout(typedNote);
    return {
      box: {
        left: (typedNote.x + (layout.width - layout.textWidth) / 2 - camera.x) * camera.zoom,
        top: (layout.textY - camera.y) * camera.zoom,
        width: layout.textWidth * camera.zoom,
      },
      fontSize: layout.fontSize * camera.zoom,
      lineHeight: layout.lineHeight * camera.zoom,
      lineCount: layout.lines.length,
    };
  }, [typedNote, textEditingAt, camera]);

  // The table being worked on, as it is drawn: holding what is being typed.
  const openTable = useMemo(() => {
    const id = isIdle ? workedTableId : undefined;
    const shape = id === undefined ? undefined : shapesForRender.find((it) => it.id === id);
    return shape && isTable(shape) ? shape : null;
  }, [isIdle, workedTableId, shapesForRender]);

  const textEditorScreenPosition =
    textEditingAt && textEditorWorldPosition
      ? {
          x: (textEditorWorldPosition.x - camera.x) * camera.zoom,
          y: (textEditorWorldPosition.y - camera.y) * camera.zoom,
        }
      : null;

  // --- the phone's bottom dock ---------------------------------------------
  // Its height, as `--cf-phone-dock-height` on the editor, for what has to
  // stand above it: the style panel and the notices. It changes with the
  // button size and when the actions row wraps on the narrowest phones.
  const phoneDockObserver = useRef<ResizeObserver | null>(null);
  const [phoneDockHeight, setPhoneDockHeight] = useState(0);
  // The desktop dock's width, which the zoom panel beside it folds to keep clear of.
  const [dockWidth, setDockWidth] = useState<number | null>(null);
  const dockObserver = useRef<ResizeObserver | null>(null);
  const measureDock = useCallback((dock: HTMLDivElement | null) => {
    dockObserver.current?.disconnect();
    dockObserver.current = null;
    if (!dock) return;
    const observer = new ResizeObserver(() => setDockWidth(dock.offsetWidth));
    observer.observe(dock);
    dockObserver.current = observer;
  }, []);

  const measurePhoneDock = useCallback((dock: HTMLDivElement | null) => {
    phoneDockObserver.current?.disconnect();
    phoneDockObserver.current = null;
    if (!dock) return;
    const observer = new ResizeObserver(() => {
      editorRef.current?.style.setProperty('--cf-phone-dock-height', `${dock.offsetHeight}px`);
      setPhoneDockHeight(dock.offsetHeight);
    });
    observer.observe(dock);
    phoneDockObserver.current = observer;
  }, []);

  // --- typing on a phone ---------------------------------------------------
  // While words are being typed on a phone the bottom chrome steps aside for
  // the keyboard, a Done button stands on the keyboard's top edge, and the
  // board slides the words above it.
  const keyboardTopEdge = useKeyboardTop();
  const typingOnPhone =
    phone && (Boolean(textEditorScreenPosition) || Boolean(editingNote) || cellTyping !== null);
  const typedCellTable = cellTyping ? openTable : null;
  useEffect(() => {
    if (!typingOnPhone || keyboardTopEdge === null) return;
    const root = editorRef.current;
    const board = containerRef.current?.getBoundingClientRect();
    if (!root || !board) return;
    const zoom = cameraRef.current.zoom;
    const rect =
      typedCellTable && pickedCell
        ? tableCellRect(typedCellTable, pickedCell.row, pickedCell.column)
        : editingTextShape
          ? computeBoundingRect([editingTextShape])
          : textEditorWorldPosition
            ? { ...textEditorWorldPosition, width: 160 / zoom, height: 48 / zoom }
            : null;
    if (!rect) return;
    const topBar = root.querySelector('.cf-top-right-dock')?.getBoundingClientRect();
    const next = cameraKeepingInView(rect, cameraRef.current, {
      left: 8,
      top: (topBar ? topBar.bottom - board.top : 0) + 8,
      right: board.width - 8,
      // Clear of the Done button on the keyboard's edge.
      bottom: keyboardTopEdge - board.top - 56,
    });
    if (next) actorRef.send({ type: 'SET_CAMERA', camera: next });
  }, [
    typingOnPhone,
    keyboardTopEdge,
    editingTextShape,
    textEditorWorldPosition,
    typedCellTable,
    pickedCell,
    actorRef,
  ]);

  // --- frame rename --------------------------------------------------------
  // Local state rather than a machine event: renaming edits one field of one
  // shape and commits straight to the document, where text editing has to
  // create, update or delete a shape depending on what was typed.
  const renamingFrame = renamingFrameId
    ? (shapes.find((s) => s.id === renamingFrameId && isFrame(s)) as FrameShape | undefined)
    : undefined;

  const frameNameEditor = renamingFrame
    ? (() => {
        const label = frameLabelBounds(renamingFrame, camera.zoom);
        return {
          frame: renamingFrame,
          position: {
            x: (label.x - camera.x) * camera.zoom,
            y: (label.y - camera.y) * camera.zoom,
          },
          // The label is drawn in screen pixels, so its box in world units
          // scales back to a constant height however far the board is zoomed.
          height: label.height * camera.zoom,
          fontSize: FRAME_LABEL_FONT_SIZE,
        };
      })()
    : null;

  // An embed deleted or hidden — here or by someone else — while its page has
  // the presses gives them back, rather than leaving a ghost taking them.
  useEffect(() => {
    if (activeEmbedId && !shownShapes.some((shape) => shape.id === activeEmbedId)) {
      setActiveEmbedId(null);
    }
  }, [activeEmbedId, shownShapes]);

  // A frame deleted by a collaborator while its name was open for editing
  // leaves the input floating over nothing.
  useEffect(() => {
    if (renamingFrameId && !renamingFrame) setRenamingFrameId(null);
  }, [renamingFrameId, renamingFrame]);

  const editingFrameIds = useMemo(
    () => (renamingFrameId ? new Set([renamingFrameId]) : undefined),
    [renamingFrameId],
  );

  const handleCommitFrameName = useCallback(
    (name: string) => {
      if (renamingFrameId) {
        // Stored trimmed, and a name emptied out goes back to the default
        // label rather than leaving the frame with no handle at all.
        doc.updateShape(renamingFrameId, { name: name.trim() });
        doc.breakUndoGroup();
      }
      setRenamingFrameId(null);
    },
    [doc, renamingFrameId],
  );

  const handleCancelFrameName = useCallback(() => setRenamingFrameId(null), []);
  // The scale new text would be committed at, which the overlay has to preview
  // as well as the draft: with dynamic size on it cancels the zoom exactly, so
  // what is being typed stays at the size the panel says however far out the
  // board is.
  const newTextScale = newShapeScale(camera, preferences.values.dynamicSize);
  // Editing an existing shape shows that shape's own type; new text previews
  // the style the panel is set to. Either way the overlay is set the way the
  // commit will be, so nothing shifts at the moment it lands.
  const arrowLabelType = editingArrow ? arrowLabelFont(editingArrow) : null;
  const typedWords = editingText ?? editingTopic;
  // A shape's words are laid out on the shape as it is while being typed into,
  // grown to hold them, so the overlay stands where they will be drawn.
  const typedContainer = editingContainer
    ? (shapesForRender.find((shape) => shape.id === editingContainer.id) as
        | TextContainerShape
        | undefined)
    : undefined;
  const typedLayout = typedContainer ? shapeTextLayout(typedContainer, { caret: true }) : null;
  const textEditorFontSize =
    (typedLayout?.fontSize ??
      arrowLabelType?.fontSize ??
      (typedWords ? fontSizeOf(typedWords) : itemStyle.fontSize * newTextScale)) * camera.zoom;
  const textEditorFontFamily =
    typedLayout?.fontFamily ??
    arrowLabelType?.fontFamily ??
    (typedWords ? typedWords.fontFamily : itemStyle.fontFamily);
  // A turned shape's words are typed turned with it, about the shape's middle.
  const turnedWords = typedContainer ?? editingText;
  const textEditorTurn =
    turnedWords && shapeAngle(turnedWords) !== 0
      ? (() => {
          const centre = rectCentre(shapeBox(turnedWords));
          return {
            angle: shapeAngle(turnedWords),
            centre: {
              x: (centre.x - camera.x) * camera.zoom,
              y: (centre.y - camera.y) * camera.zoom,
            },
          };
        })()
      : undefined;
  const editingCode = editingText && isBlock(editingText, 'code') ? editingText : null;
  const codeEditorBox = (() => {
    const drawn = editingCode && shapesForRender.find((shape) => shape.id === editingCode.id);
    if (!drawn || !isBlock(drawn, 'code')) return null;
    const { box, textX, textY, lines, lineHeight, fontSize, fontFamily } = textBlockLayout(drawn);
    return {
      box: {
        left: (textX - camera.x) * camera.zoom,
        top: (textY - camera.y) * camera.zoom,
        width: box.x + box.width - textX,
        height: lines.length * lineHeight,
      },
      fontSize,
      lineHeight,
      fontFamily,
      zoom: camera.zoom,
    };
  })();
  const textEditorWrap = typedLayout
    ? {
        x: (typedLayout.area.x - camera.x) * camera.zoom,
        y: (typedLayout.area.y - camera.y) * camera.zoom,
        width: typedLayout.area.width * camera.zoom,
        height: typedLayout.area.height * camera.zoom,
        textAlign: typedLayout.textAlign,
      }
    : undefined;
  // Resolved for the board being typed on, so the caret's text is the colour
  // the shape takes the moment it is committed.
  const textEditorColor = editingTopic
    ? topicInk(editingTopic, resolvedTheme === 'dark')
    : editingContainer?.textColor
      ? // Words with a colour of their own are that colour on either board.
        editingContainer.textColor
      : strokeColorFor(
          editingArrow?.strokeColor ??
            editingContainer?.strokeColor ??
            editingText?.strokeColor ??
            itemStyle.strokeColor,
          resolvedTheme === 'dark',
        );

  // Rebuilt only when the marked set actually changes, so the static canvas
  // isn't invalidated on every pointer move of an eraser stroke.
  const pendingErasureIds = useMemo(() => new Set(erasePending), [erasePending]);

  const spatialIndex = useMemo(() => {
    const index = new SpatialIndex();
    index.rebuild(shapes);
    return index;
  }, [shapes]);

  // --- comments -----------------------------------------------------------
  // Who a comment written here is signed by: the token's copy of the account,
  // as the rest of this window shows it.
  // The username comes from the profile, as the one on the presence record does.
  const commentAuthor = useMemo(
    () =>
      user
        ? { id: user.id, name: user.name, ...(ownUsername ? { username: ownUsername } : {}) }
        : null,
    [user, ownUsername],
  );

  // Who a comment here can name with an @: whoever is on the board now, and
  // whoever has written or been named on it before. The full list of a board's
  // members is its owner's to see, so it is not what this is drawn from.
  const mentionable = useMemo(
    () =>
      mentionablePeople(
        roster.map((entry) => ({
          id: entry.userId,
          name: entry.name,
          ...(entry.username ? { username: entry.username } : {}),
        })),
        comments.threads,
        userId,
      ),
    [roster, comments.threads, userId],
  );

  // Photos for everyone who has written on this board, for whoever is about
  // to, and for anyone who can be named. Asked for by id, so an author who is
  // no longer connected — or no longer on the board — still has their face
  // beside what they said.
  const commentPeople = useMemo(() => {
    const ids = new Set<string>(mentionable.map((person) => person.id));
    for (const thread of comments.threads) {
      for (const comment of thread.comments) ids.add(comment.authorId);
    }
    if (userId && !user?.isGuest) ids.add(userId);
    return [...ids].map((id) => ({ id }));
  }, [comments.threads, mentionable, userId, user?.isGuest]);
  const commentPhotos = useAvatarUrls({ boardId, token: authToken, subjects: commentPeople });
  const unreadThreads = useUnreadThreads(
    boardId,
    comments.threads,
    userId,
    commenting.openThreadId,
  );

  const commentTargetHere = useCallback(
    (point: Point) => commentTargetAt(point, shownShapes, spatialIndex, camera.zoom),
    [shownShapes, spatialIndex, camera.zoom],
  );

  // A comment naming people: the gateway emails them, reading the comment off
  // the board rather than taking it from here.
  const reportCommentMentions = useCallback(
    (threadId: string, commentId: string) =>
      reportMentions(authToken, boardId, threadId, commentId),
    [authToken, boardId],
  );

  // A comment posted is what the tool was picked up for, so it is put down.
  const finishCommenting = useCallback(() => {
    if (actorRef.getSnapshot().context.activeTool === 'comment') {
      actorRef.send({ type: 'SELECT_TOOL', tool: 'select' });
    }
  }, [actorRef]);

  // Picked from the list: open the thread at its pin. The board stays where it
  // is when the pin is already in view — moving a board someone is looking at,
  // to show them something they can see, reads as the board jumping. It is
  // only brought to a pin that is out of view, and then the pin is put left of
  // centre, so that the thread opening to its right sits in the middle of the
  // view rather than running off the edge of it.
  const { openThread: openCommentThread } = commenting;
  const showCommentThread = useCallback(
    (thread: CommentThread) => {
      if (!preferences.values.showComments) preferences.set('showComments', true);
      const point = anchorPoint(thread.anchor, new Map(shapes.map((shape) => [shape.id, shape])));
      const view = actorRef.getSnapshot().context.camera;
      const pin = { x: (point.x - view.x) * view.zoom, y: (point.y - view.y) * view.zoom };
      if (!isPinInView(pin, { width, height })) {
        actorRef.send({
          type: 'SET_CAMERA',
          camera: {
            x: point.x - (width / 2 - THREAD_LEAD) / view.zoom,
            y: point.y - height / 2 / view.zoom,
            zoom: view.zoom,
          },
        });
      }
      openCommentThread(thread.id);
    },
    [actorRef, shapes, width, height, preferences, openCommentThread],
  );

  // The composer belongs to the tool that opened it: switch away, and it goes
  // too. What was typed is kept for the next one.
  const { closePending } = commenting;
  useEffect(() => {
    if (activeTool !== 'comment') closePending();
  }, [activeTool, closePending]);

  // --- properties panel ---------------------------------------------------
  // The panel edits the selection when there is one, and otherwise the style
  // the next drawn shape will take. That second mode is why it shows for an
  // active drawing tool on an empty canvas.
  const selectedShapes = useMemo(
    () => shapes.filter((s) => selectedIds.includes(s.id)),
    [shapes, selectedIds],
  );

  const toolShapeKind =
    activeTool in TOOL_TO_SHAPE_KIND
      ? TOOL_TO_SHAPE_KIND[activeTool as keyof typeof TOOL_TO_SHAPE_KIND]
      : null;

  const propertyShapeKinds = useMemo<Shape['kind'][]>(() => {
    if (selectedShapes.length > 0) return [...new Set(selectedShapes.map((s) => s.kind))];
    return toolShapeKind ? [toolShapeKind] : [];
  }, [selectedShapes, toolShapeKind]);

  // The bucket shares its fill colour, pattern and opacity with the shape
  // tools, so the panel edits the same style for it — showing the colour it
  // will actually pour, which is never transparent.
  const editingBucket = activeTool === 'bucket' && selectedShapes.length === 0;
  const pourColor = bucketFillColor(itemStyle.fillColor);
  // Every selected shape has words written inside it, so their font applies.
  const propertyHasText =
    selectedShapes.length > 0 &&
    selectedShapes.every((shape) => isTextContainer(shape) && shapeTextOf(shape) !== '');

  // Every outline being edited, or about to be drawn, has no straight corners
  // — a cloud, a cylinder — so the Corners setting would do nothing to it.
  const propertyCornerless =
    selectedShapes.length > 0
      ? selectedShapes.every((shape) => isGeo(shape) && !geoHasCorners(shape.geo))
      : activeTool === 'geo' && !geoHasCorners(itemStyle.geo);

  // The outline the selection can be turned from: only when every selected
  // shape is a box that takes any outline, none is locked, and the board can
  // be edited. The first shape's, as every other control shows the first's.
  const propertyOutline: BoxOutline | null =
    !readOnly &&
    selectedShapes.length > 0 &&
    editableIds.length === selectedShapes.length &&
    selectedShapes.every(isTextContainer)
      ? boxOutlineOf(selectedShapes[0] as TextContainerShape)
      : null;

  // The kind of list the selected words are in, when every selected shape has
  // words that can be one and can be changed. Undefined offers no choice.
  const listKind = useMemo(() => {
    if (readOnly || selectedShapes.length === 0 || editableIds.length !== selectedShapes.length) {
      return undefined;
    }
    const kinds = new Set<ListKind | 'none' | null>();
    for (const shape of selectedShapes) {
      if (!canHoldList(shape) || listWordsOf(shape).trim() === '') return undefined;
      kinds.add(listKindOf(listWordsOf(shape)));
    }
    return kinds.size === 1 ? [...kinds][0]! : null;
  }, [readOnly, selectedShapes, editableIds]);

  const firstSelected = selectedShapes[0];
  // Only notes being edited, selected or about to be put down. The panel
  // shows a note's paper, size and alignment in the places every shape's
  // fill, size and alignment go, and a choice made for the tool is
  // remembered for notes alone — see `ItemStyle`.
  const editingNotes =
    propertyShapeKinds.length > 0 && propertyShapeKinds.every((kind) => kind === 'note');
  const propertyStyle: ItemStyle = firstSelected
    ? mapStyleFor(firstSelected, shapes, itemStyleFromShape(firstSelected, itemStyle))
    : editingBucket
      ? { ...itemStyle, fillColor: pourColor }
      : editingNotes
        ? {
            ...itemStyle,
            fillColor: itemStyle.noteColor,
            fontSize: itemStyle.noteFontSize,
            textAlign: itemStyle.noteTextAlign,
          }
        : itemStyle;

  // Nothing in the properties panel does anything for a viewer, and offering
  // controls that silently no-op is worse than not offering them. Focus mode
  // puts it away with the rest of the chrome.
  //
  // Nor for a selection that is all locked: every control would be refused.
  const showProperties =
    !readOnly &&
    !chromeHidden &&
    (selectedShapes.length > 0 ? !selectionLocked : toolShapeKind !== null || editingBucket);

  // On a phone the style panel waits behind a button in the actions row: open
  // all the time, even narrow, it would sit over the shapes it styles.
  const [phoneStyleOpen, setPhoneStyleOpen] = useState(false);
  // Where the floating style bar was moved to by hand; null while it follows
  // the selection.
  const [haloPin, setHaloPin] = useState<{ left: number; top: number } | null>(null);
  useEffect(() => {
    if (!showProperties || !phone) setPhoneStyleOpen(false);
  }, [showProperties, phone]);

  /**
   * The selection's box in board pixels, for the floating style bar to sit
   * over. Follows every pan and zoom, since the camera is part of it.
   */
  const worksOnTable = cells.table !== null;
  const selectionOnBoard = useMemo(() => {
    const rect = computeBoundingRect(selectedShapes);
    if (!rect) return null;
    // Clear of what a table is worked on by, which stands just outside it.
    const reach = worksOnTable ? TABLE_HANDLES_REACH : 0;
    return {
      x: (rect.x - camera.x) * camera.zoom - reach,
      y: (rect.y - camera.y) * camera.zoom - reach,
      width: rect.width * camera.zoom + reach * 2,
      height: rect.height * camera.zoom + reach * 2,
    };
  }, [selectedShapes, camera, worksOnTable]);

  // The one shape a link box can speak for. It shows that shape's link, or
  // the field for one, and steps aside while the shape is on the move or its
  // text is open — view mode selects nothing, so it never shows there.
  const linkShape = selectedShapes.length === 1 ? selectedShapes[0]! : null;
  const embedEditingId =
    embedPlacement && 'editingId' in embedPlacement ? embedPlacement.editingId : null;
  const embedEditingShape = embedEditingId
    ? shapes.find((s): s is EmbedShape => s.id === embedEditingId && isEmbed(s))
    : undefined;
  // Deleted — here or by someone else — while its link was open for editing:
  // there is nothing left for the field to change.
  useEffect(() => {
    if (embedEditingId && !embedEditingShape) setEmbedPlacement(null);
  }, [embedEditingId, embedEditingShape]);
  const linkEditing = linkShape !== null && linkEditingId === linkShape.id && !readOnly;
  // The padlock a click on a locked shape put up, for as long as what it
  // stands for is still locked and still there to stand over. A viewer is
  // never offered one: unlocking is an edit.
  const padlock = useMemo(() => {
    if (!activeLock || readOnly || viewMode) return null;
    if (!activeLock.every((id) => lockedIds.has(id))) return null;
    const ids = new Set(activeLock);
    const rect = computeBoundingRect(shapes.filter((shape) => ids.has(shape.id)));
    if (!rect) return null;
    return {
      ids: activeLock,
      anchor: {
        x: (rect.x - camera.x) * camera.zoom,
        y: (rect.y - camera.y) * camera.zoom,
        width: rect.width * camera.zoom,
        height: rect.height * camera.zoom,
      },
    };
  }, [activeLock, readOnly, viewMode, lockedIds, shapes, camera]);

  const showLinkBox =
    linkShape !== null &&
    selectionOnBoard !== null &&
    !viewMode &&
    !isReachingGesture &&
    editingTextShapeId !== linkShape.id &&
    (linkEditing || Boolean(linkShape.link));

  const handleStyleChange = useCallback(
    (patch: Partial<ItemStyle>, transient = false) => {
      // Always remember the choice, so the next shape drawn inherits it — a
      // note's paper, size and alignment as the next note's, and not as the
      // fill, size and alignment of everything else.
      if (editingNotes) {
        const { fillColor, fontSize, textAlign, ...shared } = patch;
        actorRef.send({
          type: 'SET_ITEM_STYLE',
          style: {
            ...shared,
            ...(fillColor && { noteColor: fillColor }),
            ...(fontSize !== undefined && { noteFontSize: fontSize }),
            ...(textAlign && { noteTextAlign: textAlign }),
          },
        });
      } else {
        actorRef.send({ type: 'SET_ITEM_STYLE', style: patch });
      }
      if (selectedIds.length === 0) return;
      // A map's layout and lines belong to the map, which keeps them on its
      // centre, and an outline only means something to a topic.
      const { mapLayout, mapLines, topicShape, ...rest } = patch;
      const current = doc.getShapes();
      doc.batch(() => {
        for (const id of selectedIds) {
          const shape = current.find((candidate) => candidate.id === id);
          doc.updateShape(
            id,
            shape && isText(shape) && shape.block ? forBlock(shape.block, rest) : rest,
          );
        }
        if (rest.arrowType !== undefined) rerouteRetypedArrows(doc, current, selectedIds);
        const topics = selectedIds.filter((id) =>
          current.some((shape) => shape.id === id && isTopic(shape)),
        );
        if (topicShape) for (const id of topics) doc.updateShape(id, { topicShape });
        if (mapLayout || mapLines) {
          for (const id of withMindMapRoots(topics, current)) {
            doc.updateShape(id, {
              ...(mapLayout && { mapLayout }),
              ...(mapLines && { mapLines }),
            });
          }
        }
        if (rest.fontSize !== undefined || rest.fontFamily !== undefined) {
          // A bigger or wider font can need more room than a shape's words had.
          const selected = new Set(selectedIds);
          for (const shape of doc.getShapes()) {
            if (!selected.has(shape.id) || !isTextContainer(shape)) continue;
            const fitted = fitShapeToText(shape);
            if (fitted !== shape) {
              doc.updateShape(shape.id, {
                x: fitted.x,
                y: fitted.y,
                width: fitted.width,
                height: fitted.height,
              });
            }
          }
          // A note's, a table's or a shape's words grown can grow it,
          // and the arrows attached to it go where its edge now is.
          const grown = selectedIds.filter((id) =>
            current.some(
              (shape) =>
                shape.id === id &&
                (isNote(shape) ||
                  isTable(shape) ||
                  isTextContainer(shape) ||
                  (isText(shape) && shape.block !== undefined)),
            ),
          );
          if (grown.length > 0) settleBoundArrowsInDocument(doc, new Set(grown));
        }
      });

      if (!transient) doc.breakUndoGroup();
    },
    [actorRef, doc, selectedIds, editingNotes],
  );

  /**
   * Turn the selected boxes into another outline — a box into a cloud — as one
   * step to undo. Each keeps its id, so it stays selected and its arrows and
   * comments stay attached; its words are given room if the new outline has
   * less; and arrow ends held to where its old outline was are moved onto the
   * new one.
   */
  /** Write new words into shapes, as one step: grown to hold them, arrows following. */
  const rewriteWords = useCallback(
    (ids: readonly string[], rewrite: (words: string) => string) => {
      const wanted = new Set(ids);
      const changed = new Set<string>();
      doc.batch(() => {
        for (const shape of doc.getShapes()) {
          if (!wanted.has(shape.id) || !canHoldList(shape)) continue;
          const words = listWordsOf(shape);
          const next = rewrite(words);
          if (next === words) continue;
          changed.add(shape.id);
          if (!isTextContainer(shape)) {
            doc.updateShape(shape.id, { text: next });
            continue;
          }
          const fitted = fitShapeToText({ ...shape, label: next });
          doc.updateShape(shape.id, {
            label: next,
            x: fitted.x,
            y: fitted.y,
            width: fitted.width,
            height: fitted.height,
          });
        }
        if (changed.size > 0) settleBoundArrowsInDocument(doc, changed);
      });
      if (changed.size > 0) doc.breakUndoGroup();
    },
    [doc],
  );
  const handleListChange = useCallback(
    (kind: ListKind | 'none') => rewriteWords(editableIds, (words) => withListKind(words, kind)),
    [rewriteWords, editableIds],
  );
  const handleListKey = useCallback(
    (kind: ListKind) => {
      if (listKind !== undefined) handleListChange(listKind === kind ? 'none' : kind);
    },
    [listKind, handleListChange],
  );
  const handleTick = useCallback(
    (shapeId: string, line: number) =>
      rewriteWords([shapeId], (words) => withBoxToggled(words, line)),
    [rewriteWords],
  );

  const handleReshape = useCallback(
    (outline: BoxOutline) => {
      // Remembered, as any style is, so the Shapes button offers it next.
      if (isGeoKind(outline)) actorRef.send({ type: 'SET_ITEM_STYLE', style: { geo: outline } });
      const editable = new Set(editableIds);
      const targets = doc
        .getShapes()
        .filter(
          (shape): shape is TextContainerShape => editable.has(shape.id) && isTextContainer(shape),
        );
      const edges = actorRef.getSnapshot().context.itemStyle.edges;
      const changed = new Set<string>();
      doc.batch(() => {
        for (const shape of targets) {
          const reshaped = reshapeBox(shape, outline, edges);
          if (reshaped === shape) continue;
          doc.replaceShape(fitShapeToText(reshaped));
          changed.add(shape.id);
        }
        if (changed.size === 0) return;
        const after = doc.getShapes();
        const byId = new Map(after.map((shape) => [shape.id, shape]));
        for (const shape of after) {
          if (!isArrow(shape)) continue;
          const landed = withEndsOnOutline(shape, changed, byId);
          if (!landed) continue;
          // The shape changed under the arrow, which is not an edit of the arrow.
          doc.updateShape(
            shape.id,
            { startBinding: landed.startBinding, endBinding: landed.endBinding } as Partial<Shape>,
            { allowLocked: true },
          );
        }
        settleBoundArrowsInDocument(doc, changed);
      });
      doc.breakUndoGroup();
    },
    [actorRef, doc, editableIds],
  );

  const dragOriginsRef = useRef<Record<string, Shape>>({});
  /** The note a drag took hold of, and the free spots beside others it can settle into. */
  const noteSpotsRef = useRef<{ note: NoteShape; spots: Point[] } | null>(null);
  /** Locked members of a frame being dragged, which go where it goes. */
  const carriedLockedRef = useRef<ReadonlySet<string>>(EMPTY_IDS);
  const resizeOriginRef = useRef<Shape | null>(null);
  /** The angle the turn in progress last wrote, so a still pointer writes nothing. */
  const turnedToRef = useRef<number | null>(null);
  /**
   * The line or arrow a point-drag started from, already carrying any point the
   * gesture created and with the dragged end's attachment let go.
   */
  const vertexOriginRef = useRef<Shape | null>(null);
  /** Whether this point-drag has already written the attachment it let go of. */
  const vertexReleasedRef = useRef(false);
  const pointerDownWorldRef = useRef<Point | null>(null);
  /** Previous point of the eraser stroke, so each move sweeps a segment. */
  const lastErasePointRef = useRef<Point | null>(null);
  /**
   * Where the pointer last was on the canvas itself, in screen pixels.
   *
   * Screen and not world, because edge scrolling asks how close the pointer is
   * to the edge of the viewport — a question about the window, which a world
   * point stops being able to answer the moment the camera moves.
   */
  const lastCanvasPointRef = useRef<Point | null>(null);

  /**
   * What the gesture in progress can line up with, measured once when it began.
   *
   * A ref and not state: it is read inside pointer handlers and never rendered,
   * and re-measuring the board on every pointer move would make the cost of a
   * drag depend on how much is on the board rather than on how far it moved.
   *
   * Measured whatever the snapping preference says, because the override key
   * can be taken up in the middle of a drag and there is no second chance to
   * look at where everything was when it started.
   */
  /**
   * Whether the override key was down the last time the pointer reported in.
   *
   * Pointer up carries no modifiers, and the decision about what an arrow
   * attaches to is made once it is released — so the key state has to have been
   * kept from the last move that did report it.
   */
  const snapOverrideRef = useRef(false);

  /**
   * Whether an arrow released now takes hold of what it landed on.
   *
   * A ref because the answer is wanted where a shape is committed, which is a
   * subscription rather than a render: reading the preference there directly
   * would tear that subscription down and rebuild it every time anything else
   * on the preferences menu was ticked. The override key is the one that
   * governs snapping — told not to line an arrow up with a shape, the editor
   * does not attach it to that shape either.
   */
  const bindArrowsRef = useRef(false);
  /** The arrow an arrow being drawn was started on, to fork once it is let go; see `ForkPress`. */
  const forkPressRef = useRef<ForkPress | null>(null);
  bindArrowsRef.current = preferences.values.arrowBinding && !snapOverrideRef.current;

  /** Arrows this gesture has to redraw, decided once when it began. */
  const boundArrowsRef = useRef<ReadonlySet<string>>(EMPTY_IDS);
  /**
   * Where the shapes a gesture moves stood when it began, padded as a route
   * keeps clear of them: an elbow arrow that went round one of them is routed
   * again once it has gone, and straightens. Empty when the board has no
   * routed elbow arrows to care.
   */
  const detourZonesRef = useRef<readonly Rect[]>(NO_ZONES);
  /**
   * The board as this gesture last left it.
   *
   * Only built when there is an attached arrow to redraw, and then kept current
   * by hand as shapes move, so a drag costs one pass at the start rather than a
   * full read of the document on every frame.
   */
  const gestureShapesRef = useRef<Map<string, Shape>>(new Map());

  const snapTargetsRef = useRef<SnapTargets>(NO_SNAP_TARGETS);
  const [snapGuides, setSnapGuides] = useState<readonly SnapGuide[]>(EMPTY_GUIDES);
  const snapGuidesRef = useRef<readonly SnapGuide[]>(EMPTY_GUIDES);

  /**
   * Show a set of guides, if they are not the ones already up.
   *
   * Holding a shape against an edge produces the identical answer every frame,
   * and re-rendering the canvas each time for a picture that has not changed is
   * the difference between a smooth drag and a stuttering one.
   */
  const showSnapGuides = useCallback((next: readonly SnapGuide[]) => {
    if (guidesEqual(snapGuidesRef.current, next)) return;
    snapGuidesRef.current = next;
    setSnapGuides(next);
  }, []);

  /**
   * Where the end of an arrow being drawn or dragged would attach: the shape
   * outlined and the spot marked. Set only when it changes, as the guides are,
   * since an end held over one spot gives the same answer every frame.
   */
  const [bindingHint, setBindingHint] = useState<BindingHint | null>(null);
  const bindingHintRef = useRef<BindingHint | null>(null);
  const showBindingHint = useCallback((next: BindingHint | null) => {
    const shown = bindingHintRef.current;
    const same =
      shown === next ||
      (shown !== null &&
        next !== null &&
        shown.shapeId === next.shapeId &&
        shown.point.x === next.point.x &&
        shown.point.y === next.point.y);
    if (same) return;
    bindingHintRef.current = next;
    setBindingHint(next);
  }, []);

  // Selection is a transition, not a stream — publishing it from an effect
  // rather than the pointer handlers means marquee, click, shortcut and undo
  // all reach collaborators through the same path.
  useEffect(() => {
    setSelection(selectedIds);
  }, [selectedIds, setSelection]);

  /**
   * What collaborators see us drawing right now.
   *
   * Both sources resolve here rather than each publishing for itself, because
   * only one draft can be on the wire at a time and two writers would take
   * turns clearing each other.
   *
   * Text is deliberately limited to a new box. Editing an existing one leaves
   * the original in the document, where it is still being drawn on everyone
   * else's static layer — a draft on top of it would read as the text doubled
   * rather than as it being changed.
   */
  // A session starts holding whatever the overlay opens with, so an arrow
  // reopened for editing keeps the gap its existing label already had instead
  // of collapsing to a caret and springing back on the first keystroke. Read
  // through a ref because the value belongs to the session the effect is
  // starting, not to every render that changes it.
  const openingTextRef = useRef(editingTextInitialValue);
  openingTextRef.current = editingTextInitialValue;
  // Before the paint, so a topic opened for typing is never drawn for a frame
  // holding the words from the one opened before it.
  // Which session `liveText` belongs to. For the one render between a new
  // session starting and this resetting it, `liveText` still holds the last
  // session's words, and those must not go out as this one's.
  const [liveTextAt, setLiveTextAt] = useState(textEditingAt);
  useLayoutEffect(() => {
    setLiveText(openingTextRef.current ?? '');
    setLiveTextAt(textEditingAt);
  }, [textEditingAt]);

  /**
   * Words typed into a shape already on the board go out as they are typed,
   * so everyone sees them letter by letter — as a new text box is seen
   * through its draft. Cleared the moment typing ends; the words that were
   * kept arrive through the document.
   */
  useEffect(() => {
    if (cellTyping) {
      const { tableId, text, cell } = cellTyping;
      setTyping({ shapeId: tableId, text, cell });
      return;
    }
    const typed = editingTextShapeId ? shapes.find((s) => s.id === editingTextShapeId) : undefined;
    if (!typed || !(isTopic(typed) || isText(typed) || isNote(typed) || isArrow(typed))) {
      setTyping(null);
      return;
    }
    const text = liveTextAt === textEditingAt ? liveText : (openingTextRef.current ?? '');
    setTyping({ shapeId: typed.id, text });
  }, [editingTextShapeId, shapes, liveText, liveTextAt, textEditingAt, cellTyping, setTyping]);

  // An elbow arrow is drawn routed from the first move: out of the side of
  // the shape it starts on, round whatever is in the way, and into the side
  // of the shape it is over — which is what it will be when let go.
  const shownNewElement = useMemo(() => {
    if (!newElement || !isArrow(newElement) || newElement.arrowType !== 'elbow') return newElement;
    return routedElbowDraft(newElement, shapes, bindArrowsRef.current);
  }, [newElement, shapes]);

  const draft = useMemo<Shape | null>(() => {
    if (shownNewElement) return shownNewElement;
    // Only a box being made from nothing: editing a shape that already exists
    // previews itself, on the shape.
    if (!textEditingAt || editingTextShapeId || !liveText.trim()) return null;
    return createText({
      id: 'draft-text',
      x: textEditingAt.x,
      y: textEditingAt.y,
      text: liveText,
      strokeColor: itemStyle.strokeColor,
      opacity: itemStyle.opacity,
      fontFamily: itemStyle.fontFamily,
      fontSize: itemStyle.fontSize,
      textAlign: itemStyle.textAlign,
      scale: newTextScale,
    });
  }, [shownNewElement, textEditingAt, editingTextShapeId, liveText, itemStyle, newTextScale]);

  // Published from the machine's own preview rather than the pointer handlers,
  // so every tool that draws something gets this for free — and so the draft
  // clears on whatever ends the gesture, commit or escape alike, without each
  // of those paths having to remember to say so.
  useEffect(() => {
    setDraft(draft);
  }, [draft, setDraft]);

  useEffect(() => {
    const sub1 = actorRef.on('shape.committed', (emitted) => {
      const shape = emitted.shape;

      if (isFrame(shape)) {
        // A frame drawn inside another belongs to it, exactly as any other
        // shape drawn there would. Without this the new frame lands loose on
        // the board and only ever gains contents, never a home.
        const onBoard = doc.getShapes();
        const parentId = frameForShape(shape, joinableFrames(onBoard, lockedShapeIds(onBoard)));
        doc.addShape(parentId ? ({ ...shape, frameId: parentId } as Shape) : shape);
        // Drawing a frame around things is the plainest way to say what
        // belongs in it, so it has to take them in.
        for (const id of shapesCapturedBy(shape, doc.getShapes())) {
          doc.updateShape(id, { frameId: shape.id });
        }
        for (const id of membersHiddenByTheirFrame(doc.getShapes())) {
          doc.bringToFront(id);
        }
        return;
      }

      // Drawn inside a frame is drawn into it. Assigned before the shape
      // lands so it never exists unowned, which would flash unclipped.
      const onBoard = doc.getShapes();
      // A note pressed down just off a free spot beside another settles into
      // it, lined up and the gap apart, as the next one in its row.
      let settled = shape;
      if (emitted.pressed && isNote(shape)) {
        const spots = freeNoteSpots(visibleShapes(onBoard), shape, new Set());
        const radius = NOTE_SPOT_RADIUS / actorRef.getSnapshot().context.camera.zoom;
        const nudge = nudgeIntoSpot(shape, spots, radius);
        if (nudge) settled = { ...shape, x: shape.x + nudge.dx, y: shape.y + nudge.dy };
      }
      const frameId = frameForShape(settled, joinableFrames(onBoard, lockedShapeIds(onBoard)));
      const inFrame = frameId ? ({ ...settled, frameId } as Shape) : settled;
      // A note is signed by whoever put it down, where there is anyone to sign.
      const author = isNote(inFrame) ? noteAuthorRef.current : undefined;
      const placed = author ? ({ ...inFrame, author } as Shape) : inFrame;

      // An arrow drawn onto a shape keeps hold of it. Decided here rather than
      // during the gesture because it is the released ends that matter, and
      // they are not settled until the arrow is.
      const bindable = isArrow(placed) && bindArrowsRef.current;
      // Started on another arrow's line: that arrow forks there first, and
      // this one is attached to the branch point it forks at, as the end of
      // any arrow is to what it is drawn from.
      const fork = forkPressRef.current;
      forkPressRef.current = null;
      // Its own undo step, the fork and the new arrow together, however soon
      // after the last edit it comes.
      if (bindable && fork) doc.breakUndoGroup();
      const junction = bindable && fork ? forkArrowOnBoard(doc, fork) : null;
      const attached = bindable ? attachArrowEnds(placed as ArrowShape, doc.getShapes()) : placed;
      // An elbow arrow lands routed, attached or not.
      const bound =
        isArrow(attached) && attached.arrowType === 'elbow'
          ? withElbowRoute(attached, shapesByIdOf(doc.getShapes()))
          : attached;
      doc.addShape(bound);

      // Settled straight away, so an arrow drawn across a shape stops at its
      // edge from the moment it is released rather than on the first drag.
      if (isArrow(bound) && (bound.startBinding || bound.endBinding)) {
        settleBoundArrowsInDocument(doc, new Set([bound.id]));
      }
      // The dot over every line that meets at it.
      if (junction) doc.bringToFront(junction.id);

      // A note is put down to be written on, so its words open at once.
      if (isNote(bound)) {
        actorRef.send({
          type: 'EDIT_TEXT_SHAPE',
          shapeId: bound.id,
          position: { x: bound.x, y: bound.y },
          existingText: '',
        });
      }
    });
    const sub2 = actorRef.on('shapes.deleted', (emitted) => {
      // A frame goes with what is standing in it. One undo brings the whole
      // thing back, which is the only reading that matches deleting what
      // looks on screen like a single object.
      const current = doc.getShapes();
      // Locked shapes stay, members of a deleted frame included. Left out
      // here as well as by the document, so no arrow lets go of a shape that
      // is not going and no comment is lifted off one.
      const locked = lockedShapeIds(current);
      // A topic goes with everything branching from it, as a frame goes with
      // what stands in it.
      const going = withFrameMembers(withMindMapBranches(emitted.ids, current), current).filter(
        (id) => !locked.has(id),
      );
      if (going.length === 0) return;
      releaseArrowsFrom(doc, going);
      // A comment pinned to one of these stays on the board, where its shape
      // last was — and goes back onto the shape if the delete is undone.
      const shapesById = new Map(current.map((shape) => [shape.id, shape]));
      comments.store.holdPins(new Set(going), (thread) => anchorPoint(thread.anchor, shapesById));
      doc.deleteShapes(going);
    });
    return () => {
      sub1.unsubscribe();
      sub2.unsubscribe();
    };
  }, [actorRef, doc, comments.store]);

  // --- initial view --------------------------------------------------------
  /**
   * Bring the board's content into view the first time it arrives.
   *
   * The camera starts at the origin and is never persisted, so a board whose
   * shapes sit far from (0,0) reloads to what looks like an empty canvas even
   * though every shape is present in the document — which is what opening a
   * file does, since a drawing's own coordinates are rarely near our origin.
   *
   * Only fires when nothing is on screen already, so the ordinary case of
   * content near the origin keeps the view exactly where it was.
   */
  const didInitialViewFitRef = useRef(false);

  useEffect(() => {
    didInitialViewFitRef.current = false;
  }, [boardId]);

  /**
   * The place this page was opened at, from a link to shapes on the board —
   * held until it has been gone to, or found to be gone. It outranks both the
   * view the board was left at and the fit below: someone who followed a
   * link wants what it points at.
   */
  const [arrivalLink, setArrivalLink] = useState<ShapeLinkTarget | null>(() =>
    readShapeLink(window.location.href),
  );

  useEffect(() => {
    if (!arrivalLink || width === 0 || height === 0) return;
    // Go as soon as every shape it names is here — usually from the copy kept
    // on this device, before the server has answered. Short of that, wait for
    // the board to arrive in full: only then is a missing shape really gone.
    if (!shapeLinkComplete(arrivalLink, shapes) && !boardSynced) return;

    setArrivalLink(null);
    // Off the address once used, so a reload returns to wherever the board
    // is left, and Copy board link copies the board rather than this place.
    window.history.replaceState(
      window.history.state,
      '',
      withoutShapeLink(window.location.href).href,
    );

    const rect = shapeLinkRect(arrivalLink, shownShapes);
    if (!rect) {
      setNotice(shapesNotFound());
      return;
    }
    didInitialViewFitRef.current = true;
    actorRef.send({
      type: 'SET_CAMERA',
      camera: fitRectToViewport(rect, { width, height }, { maxZoom: 1 }),
    });
  }, [arrivalLink, shapes, shownShapes, boardSynced, width, height, actorRef]);

  /**
   * The comment thread this page was opened at, from a link to it — a mention
   * email's. Held until the thread has arrived and been opened at its pin, or
   * the board has arrived in full without it.
   */
  const [arrivalThreadId, setArrivalThreadId] = useState<string | null>(() =>
    new URL(window.location.href).searchParams.get(COMMENT_PARAM),
  );

  useEffect(() => {
    if (!arrivalThreadId || width === 0 || height === 0) return;
    const thread = comments.threads.find((candidate) => candidate.id === arrivalThreadId);
    if (!thread && !boardSynced) return;

    setArrivalThreadId(null);
    // Off the address once used, as a link to shapes is.
    const here = new URL(window.location.href);
    here.searchParams.delete(COMMENT_PARAM);
    window.history.replaceState(window.history.state, '', here.href);

    if (!thread) {
      setNotice(commentNotFound());
      return;
    }
    didInitialViewFitRef.current = true;
    showCommentThread(thread);
  }, [arrivalThreadId, comments.threads, boardSynced, width, height, showCommentThread]);

  useEffect(() => {
    if (didInitialViewFitRef.current) return;
    // A link to a place on the board decides the view instead, once it can,
    // and so does one to a comment.
    if (arrivalLink || arrivalThreadId) return;
    // A board opened at the view it was left at is already looking where it
    // should be. Fitting on top of that would overrule the choice, and would
    // do it a beat late — after the content arrived, so as a visible jump.
    if (restoredViewRef.current) {
      didInitialViewFitRef.current = true;
      return;
    }
    // Wait for both the content and a measured viewport — fitting against a
    // zero-sized canvas would put the camera somewhere meaningless.
    if (shownShapes.length === 0 || width === 0 || height === 0) return;

    didInitialViewFitRef.current = true;

    const rect = computeBoundingRect(shownShapes);
    if (!rect) return;
    if (rectIntersectsViewport(rect, actorRef.getSnapshot().context.camera, { width, height })) {
      return;
    }
    actorRef.send({
      type: 'SET_CAMERA',
      camera: fitRectToViewport(rect, { width, height }, { maxZoom: 1 }),
    });
  }, [shownShapes, width, height, actorRef, restoredViewRef, arrivalLink, arrivalThreadId]);

  // The marquee is read on the frame it disappears, which is the frame the
  // gesture ended on. The index alone would answer with everything whose box
  // came near the marquee, so the shapes go through the hit test rather than
  // straight into the selection.
  const marqueeMode: MarqueeMode = preferences.values.selectOnWrap ? 'wrap' : 'overlap';
  const marqueeRef = useRef(marquee);
  useEffect(() => {
    if (marqueeRef.current && !marquee) {
      const finalMarquee = marqueeRef.current;
      const ids = hitTestMarquee(pickableShapes, spatialIndex, finalMarquee, marqueeMode).map(
        (s) => s.id,
      );
      if (ids.length > 0) {
        actorRef.send({ type: 'SELECT_ALL', shapeIds: ids });
      }
    }
    marqueeRef.current = marquee;
  }, [marquee, pickableShapes, spatialIndex, marqueeMode, actorRef]);

  /**
   * Measure what this gesture can line up with, leaving out what it is moving.
   *
   * Only what is on screen is measured, so a guide is never drawn to a shape
   * nobody can see and the cost of starting a drag follows the viewport rather
   * than the size of the board.
   */
  const measureSnapTargets = useCallback(
    (excluded: ReadonlySet<string>) => {
      // Nothing lines up with a shape nobody can see.
      snapTargetsRef.current = buildSnapTargets(
        shownShapes,
        excluded,
        worldViewport(camera, width, height),
        { midpoints: preferences.values.snapToMidpoints },
      );
    },
    [shownShapes, camera, width, height, preferences.values.snapToMidpoints],
  );

  /**
   * Snap a bare pointer position against whatever this gesture is drawing.
   *
   * The end of a line takes the nearest point outright, since it is aiming at
   * somewhere rather than lining up with something. A box corner is the other
   * case: each axis answers on its own, so a corner can take its x from one
   * neighbour and its y from another. Even spacing is not offered to either —
   * the shape is pinned at the corner the gesture started from and cannot
   * accept an offer to move bodily.
   */
  const snapForPointer = useCallback(
    (point: Point, tool: Tool) => {
      const threshold = snapThreshold(camera.zoom);
      if (DRAWS_AN_ENDPOINT.has(tool)) {
        return nearestTargetPoint(point, snapTargetsRef.current, threshold);
      }
      return resolveSnap({
        bounds: { x: point.x, y: point.y, width: 0, height: 0 },
        points: [point],
        targets: snapTargetsRef.current,
        threshold,
        gaps: false,
      });
    },
    [camera.zoom],
  );

  /**
   * Where things stood when the touch on the board went down: the edit on top
   * of the undo history, the tool, the selection. A touch can turn out to be a
   * palm the pencil arrived after, and then everything since is taken back.
   */
  const touchPressRef = useRef<{
    undoItem: object | null;
    tool: Tool;
    selectedIds: readonly string[];
  } | null>(null);

  /** The tool to go back to when a pen's eraser end lifts. */
  const eraserReturnRef = useRef<Tool | null>(null);
  /**
   * How near a shape's line the last press had to land to be on it: wider
   * for a finger or a pencil than for a mouse. Kept for what follows a press —
   * the double tap that completes it, the menu a hold opens.
   */
  const hitMarginRef = useRef(HIT_MARGIN);

  /** A press on the middle of an embed, until its lift says whether it was a click. */
  const embedPressRef = useRef<{ id: string; screen: Point; at: number } | null>(null);
  const embedActivationRef = useRef<number | undefined>(undefined);
  /** The tools a click on an embed's middle hands its page the presses under. */
  const embedClickTool = viewMode || activeTool === 'select' || activeTool === 'laser';
  /** The embed whose middle third is at `point`, topmost first, if it has a page. */
  const embedMiddleAt = useCallback(
    (point: Point): string | null => {
      const hit = hitTest(shownShapes, spatialIndex, point.x, point.y, camera.zoom, {
        margin: hitMarginRef.current,
      });
      return hit && isEmbed(hit) && resolveEmbed(hit.url) && inEmbedMiddle(hit, point.x, point.y)
        ? hit.id
        : null;
    },
    [shownShapes, spatialIndex, camera.zoom],
  );
  useEffect(() => () => window.clearTimeout(embedActivationRef.current), []);

  /**
   * Where a press with the bucket went down, until it comes up. The pour
   * waits for the lift: on the press it can't yet be told from the first
   * finger of a pinch, and a second finger, or the system taking the pointer
   * away, calls it off. Poured at the press, which is what was aimed at.
   */
  const bucketPressRef = useRef<Point | null>(null);

  const pourBucket = useCallback(
    (point: Point) => {
      if (readOnly) return;
      const outcome = planBucketFill({
        point,
        shapes: doc.getShapes(),
        hit: hitTest(pickableShapes, spatialIndex, point.x, point.y, camera.zoom, {
          margin: hitMarginRef.current,
        }),
        style: {
          fillColor: pourColor,
          fillStyle: itemStyle.fillStyle,
          opacity: itemStyle.opacity,
        },
        id: genId(),
      });
      // Each pour its own undo step, on both sides: a fill made straight after
      // drawing the outline would otherwise be taken back with it.
      switch (outcome.kind) {
        case 'create':
          doc.breakUndoGroup();
          doc.addShapeBeside(outcome.shape, outcome.placement);
          break;
        case 'restyle':
          doc.breakUndoGroup();
          doc.updateShape(outcome.id, outcome.patch);
          break;
        case 'notice':
          showToast(
            translate(
              outcome.reason === 'tooComplex'
                ? 'notices.bucketTooComplex'
                : 'notices.bucketNoRegion',
            ),
          );
          return;
        case 'none':
          return;
      }
      // The tool stays in hand and nothing is selected, so the next area is
      // one more click.
      doc.breakUndoGroup();
    },
    [
      readOnly,
      doc,
      pickableShapes,
      spatialIndex,
      camera.zoom,
      pourColor,
      itemStyle.fillStyle,
      itemStyle.opacity,
      showToast,
    ],
  );

  const handlePointerDown = useCallback(
    (
      point: Point,
      screenPoint: Point,
      button: number,
      shiftKey: boolean,
      snapOverride = false,
      pointerType = 'mouse',
    ) => {
      // A press anywhere on the board hands an embed's page back to being
      // shown, as a press outside a menu closes it. The page took the presses
      // that landed on it, so this is always one outside. A press on another
      // embed's middle is noted, to hand that one the presses if it turns out
      // to be a click.
      setActiveEmbedId(null);
      window.clearTimeout(embedActivationRef.current);
      selectionGapPressRef.current = null;
      // A press on the board puts an open link field away, as a press outside
      // a menu closes it — whatever it was waiting for is left unplaced.
      setEmbedPlacement(null);
      // The embed tool drags out the box the embed will fill, and nothing else.
      // Read off the machine rather than the render, which may not have caught
      // up with a W pressed a moment before the press.
      const embedTool = actorRef.getSnapshot().context.activeTool === 'embed';
      if (embedTool && button === 0 && !isSpacePressed && !readOnly) {
        embedDraftRef.current = { from: point, to: point };
        setEmbedDraft(embedDraftRef.current);
        return;
      }
      const embedId = button === 0 && !shiftKey && embedClickTool ? embedMiddleAt(point) : null;
      embedPressRef.current = embedId
        ? { id: embedId, screen: screenPoint, at: performance.now() }
        : null;

      // The far end of a pen that has one erases, whatever tool is in hand,
      // and the tool comes back when it lifts (see handlePointerLift). Read
      // here rather than from the render, which hasn't caught up with it yet.
      const erasing = button === PEN_ERASER_BUTTON;
      if (erasing) {
        eraserReturnRef.current = activeTool;
        actorRef.send({ type: 'SELECT_TOOL', tool: 'eraser' });
      }
      const tool: Tool = erasing ? 'eraser' : activeTool;
      const pressButton = erasing ? 0 : button;
      const margin = pointerType === 'mouse' ? HIT_MARGIN : COARSE_HIT_MARGIN;
      hitMarginRef.current = margin;
      // Its own undo step, so taking it back takes nothing else with it.
      if (pointerType === 'touch') {
        doc.breakUndoGroup();
        touchPressRef.current = {
          undoItem: doc.peekUndoItem(),
          tool: activeTool,
          selectedIds: actorRef.getSnapshot().context.selectedIds,
        };
      } else {
        touchPressRef.current = null;
      }
      notifyActivity();
      lastCanvasPointRef.current = screenPoint;
      pasteTargetRef.current = null;
      // Ahead of the tools that take the press for themselves, so a frame's
      // name is finished whichever one is in hand.
      leaveNameField();

      // The laser never reaches the machine. It selects nothing, draws nothing,
      // and marks nothing for erasure — letting POINTER_DOWN through would only
      // give it a marquee it has no use for.
      if (tool === 'laser') {
        laser.begin(point.x, point.y);
        setLasering(true);
        return;
      }
      // Nor does a comment being placed: the press opens its composer, which
      // follows the pointer until the button comes up. Any other button is
      // left to pan the board as it would with any tool.
      if (tool === 'comment' && pressButton === 0) {
        beginComment(point);
        return;
      }
      // Nor does the bucket. A press is only noted here; the pour happens on
      // the lift. Any other button, or one with Space held, pans as usual.
      bucketPressRef.current = null;
      if (tool === 'bucket' && pressButton === 0 && !isSpacePressed) {
        if (!readOnly) bucketPressRef.current = point;
        return;
      }
      // The canvas's pointerdown suppresses the browser's default focus
      // handling (see usePointerEvents), which also suppresses the native
      // blur a click-away would normally trigger on an open text editor.
      // Flush it manually so a new click can re-enter editingText.
      if (actorRef.getSnapshot().matches('editingText')) {
        leaveTextField();
      }
      // So does a table cell's, which is open with the board otherwise idle.
      commitCell();

      // The mind map tool puts a map's centre down where it is pressed, open
      // for its name, and is done: the map grows from the keyboard after
      // that. Any other button, or one with Space held, pans as usual.
      if (tool === 'mindmap' && pressButton === 0 && !isSpacePressed) {
        if (!readOnly) startMindMap(point);
        return;
      }

      let hitShapeId: string | null = null;
      let hitHandle: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | null = null;
      let hitVertex: VertexGrab | null = null;
      let hitRotate = false;

      // A press anywhere puts away the padlock a click on a locked shape put
      // up; the press below decides whether to put it back.
      setActiveLock(null);
      lockPressRef.current = null;
      cellPressRef.current = null;
      carriedLockedRef.current = EMPTY_IDS;

      if (tool === 'select' && !isSpacePressed && pressButton !== 1) {
        // A locked shape has no handles to take hold of.
        if (selectedIds.length === 1 && !lockedIds.has(selectedIds[0]!)) {
          const selectedShape = shapes.find((s) => s.id === selectedIds[0]);
          if (selectedShape && hasPointHandles(selectedShape)) {
            const handle = shapeHandleAt(selectedShape, point.x, point.y, camera.zoom);
            if (handle?.type === 'segment') {
              // A run slid sideways keeps both ends attached: nothing is let go.
              hitVertex = { index: handle.index, inserts: false, segment: true };
              vertexOriginRef.current = selectedShape;
              vertexReleasedRef.current = false;
            } else if (handle) {
              const inserts = handle.type !== 'vertex';
              hitVertex = { index: handle.index, inserts };
              // The point a midpoint handle creates is made here rather than on
              // the first move, so that every frame of the drag rewrites the
              // same shape — one already carrying the new point — instead of
              // adding another one each time the pointer moves.
              const origin = inserts
                ? withHandlePointInserted(selectedShape, handle.index, handle.x, handle.y)
                : selectedShape;
              // An end being dragged has let go of whatever it was attached to
              // by the time it has moved at all. Left in place, the binding
              // would pull the end straight back to the shape it came from.
              vertexOriginRef.current = isArrow(origin)
                ? releasedEnd(origin, handle.index)
                : origin;
              vertexReleasedRef.current = false;
            }
          } else if (selectedShape && !isJunction(selectedShape)) {
            // A branch point has no handles: it is only ever moved.
            const hitSize = phone ? PHONE_HANDLE_HIT : undefined;
            hitRotate = hitTestRotateHandle(selectedShape, point.x, point.y, camera.zoom, hitSize);
            hitHandle = hitRotate
              ? null
              : hitTestHandles(selectedShape, point.x, point.y, camera.zoom, hitSize);
            if (hitHandle !== null || hitRotate) {
              resizeOriginRef.current = selectedShape;
            }
          }
        }
        // The count on a folded topic opens it again.
        const foldedId =
          hitHandle === null && hitVertex === null && !hitRotate && !readOnly && !shiftKey
            ? mindMapFoldBadgeAt(shapes, point)
            : null;
        if (foldedId && !lockedIds.has(foldedId)) {
          doc.updateShape(foldedId, { collapsed: false });
          actorRef.send({ type: 'SELECT_ALL', shapeIds: [foldedId] });
          return;
        }
        if (hitHandle === null && hitVertex === null && !hitRotate) {
          // A locked shape is passed over for whatever is under it, as if it
          // were part of the board. The selection answers anywhere in its box,
          // so a diagonal line can be dragged by the space it spans.
          const hit = hitTest(pickableShapes, spatialIndex, point.x, point.y, camera.zoom, {
            margin,
            selectedIds,
          });
          hitShapeId = hit?.id ?? null;
          // On the table already selected, a click picks out the cell.
          const pressed =
            hit && isTable(hit) && hit.id === workedTableId && pressButton === 0 && !shiftKey
              ? tableCellAt(hit, point)
              : null;
          cellPressRef.current =
            hit && pressed ? { tableId: hit.id, ...pressed, at: screenPoint } : null;
          selectionGapPressRef.current =
            hit &&
            !shiftKey &&
            !hitTest(pickableShapes, spatialIndex, point.x, point.y, camera.zoom, { margin })
              ? screenPoint
              : null;

          if (hit) {
            const picked = (
              shiftKey || selectedIds.includes(hit.id)
                ? [...new Set([...selectedIds, hit.id])]
                : [hit.id]
            ).filter((id) => !lockedIds.has(id));
            // One topic off the centre of its map is dragged to a new place
            // in a map, rather than moved: nothing moves until it is let go,
            // and the layout says where everything goes when it is.
            topicDragRef.current =
              picked.length === 1 &&
              picked[0] === hit.id &&
              isTopic(hit) &&
              !readOnly &&
              withMindMapRoots([hit.id], shapes)[0] !== hit.id
                ? { id: hit.id, grab: { x: point.x - hit.x, y: point.y - hit.y }, drop: null }
                : null;
            // Dragging a frame drags what is standing in it. The members are
            // moved by the same loop as everything else, so the whole of
            // "a frame moves as one object" is this one expansion. A topic
            // drags its whole map, by its centre: the layout places the rest.
            const idsToMove = new Set(
              topicDragRef.current
                ? []
                : withFrameMembers(
                    withMindMapRoots(picked, shapes).filter((id) => !lockedIds.has(id)),
                    shapes,
                  ),
            );
            const origins: Record<string, Shape> = {};
            for (const s of shapes) {
              if (idsToMove.has(s.id)) origins[s.id] = s;
            }
            dragOriginsRef.current = origins;
            // A locked member goes where its frame goes. The frame is what is
            // being moved, and the lock is on the member's place in it.
            carriedLockedRef.current = new Set(
              Object.keys(origins).filter((id) => lockedIds.has(id)),
            );
          } else if (lockedIds.size > 0 && !readOnly) {
            // Nothing that can be picked up here. If a locked shape is, the
            // release below puts up its padlock — on a click, not a drag.
            const locked = hitTest(shownShapes, spatialIndex, point.x, point.y, camera.zoom, {
              margin,
            });
            if (locked && lockedIds.has(locked.id)) {
              lockPressRef.current = { id: locked.id, at: screenPoint };
            }
          }
        }
      }

      // Measured before the gesture moves anywhere, and always — the override
      // key can be pressed after a drag is under way, and by then the board has
      // already started moving underneath it.
      snapOverrideRef.current = snapOverride;

      let downPoint = point;
      if (tool === 'select' && hitVertex !== null && vertexOriginRef.current) {
        // No arrows to settle: an end being dragged has already let go, and
        // nothing can attach itself to a line or an arrow in the first place.
        measureSnapTargets(new Set([vertexOriginRef.current.id]));
        boundArrowsRef.current = EMPTY_IDS;
      } else if (
        tool === 'select' &&
        (hitHandle !== null || hitRotate) &&
        resizeOriginRef.current
      ) {
        const moving = new Set([resizeOriginRef.current.id]);
        measureSnapTargets(moving);
        boundArrowsRef.current = affectedArrowIds(shapes, moving);
        detourZonesRef.current = elbowDetourZones(shapes, moving);
        gestureShapesRef.current = shapeMapFor(
          shapes,
          boundArrowsRef.current,
          detourZonesRef.current.length > 0,
        );
      } else if (tool === 'select' && hitShapeId) {
        const moving = new Set(Object.keys(dragOriginsRef.current));
        measureSnapTargets(moving);
        // A note taken hold of is offered the free spots beside the others,
        // measured once, as everything else to snap to is.
        const held = noteAt(Object.values(dragOriginsRef.current), point);
        noteSpotsRef.current = held
          ? { note: held, spots: freeNoteSpots(shownShapes, held, moving) }
          : null;
        boundArrowsRef.current = affectedArrowIds(shapes, moving);
        detourZonesRef.current = elbowDetourZones(shapes, moving);
        gestureShapesRef.current = shapeMapFor(
          shapes,
          boundArrowsRef.current,
          detourZonesRef.current.length > 0,
        );
      } else if (DRAWS_FROM_POINTER.has(tool)) {
        measureSnapTargets(new Set<string>());
        boundArrowsRef.current = EMPTY_IDS;

        // The corner a shape is drawn out from is worth snapping too: a box
        // that starts flush with its neighbour needs no nudging afterwards.
        if (snappingActive(preferences.values.snapToObjects, snapOverride)) {
          const result = snapForPointer(point, tool);
          downPoint = { x: point.x + result.dx, y: point.y + result.dy };
        }
        // An arrow started on another arrow's line branches from it: it
        // starts on the line, and the line forks there once it is let go.
        forkPressRef.current = null;
        if (tool === 'arrow' && pressButton === 0 && !readOnly && bindArrowsRef.current) {
          const hit = hitTest(pickableShapes, spatialIndex, point.x, point.y, camera.zoom, {
            margin,
          });
          const fork =
            hit && isArrow(hit) && !lockedIds.has(hit.id)
              ? forkArrowAt(hit, point, { junction: 'fork', rest: 'fork-rest' })
              : null;
          if (fork && hit) {
            downPoint = junctionCentre(fork.junction);
            forkPressRef.current = { arrowId: hit.id, point: downPoint };
          }
        }
      } else {
        snapTargetsRef.current = NO_SNAP_TARGETS;
        boundArrowsRef.current = EMPTY_IDS;
      }
      showSnapGuides(EMPTY_GUIDES);
      showBindingHint(null);
      pointerDownWorldRef.current = downPoint;

      actorRef.send({
        type: 'POINTER_DOWN',
        point: downPoint,
        button: pressButton,
        shiftKey,
        hitShapeId,
        hitHandle,
        hitVertex,
        hitRotate,
      });

      // After POINTER_DOWN, so the machine is already in `erasing` — the idle
      // state has no ERASE_MARK handler and would drop this silently.
      // A click produces no pointer move, so mark the spot directly, otherwise
      // tapping a shape would do nothing.
      if (tool === 'eraser') {
        lastErasePointRef.current = point;
        const ids = shapesIntersectingSegment(
          pickableShapes,
          spatialIndex,
          [
            [point.x, point.y],
            [point.x, point.y],
          ],
          camera.zoom,
        );
        if (ids.length > 0) {
          actorRef.send({ type: 'ERASE_MARK', ids, restore: false });
        }
      }
    },
    [
      commitCell,
      workedTableId,
      actorRef,
      activeTool,
      doc,
      laser,
      phone,
      setLasering,
      beginComment,
      isSpacePressed,
      selectedIds,
      shapes,
      shownShapes,
      pickableShapes,
      lockedIds,
      readOnly,
      spatialIndex,
      camera.zoom,
      notifyActivity,
      measureSnapTargets,
      snapForPointer,
      showSnapGuides,
      showBindingHint,
      preferences.values.snapToObjects,
      embedClickTool,
      embedMiddleAt,
      startMindMap,
    ],
  );

  /**
   * A right-button press: make the selection match what was clicked, and note
   * which menu that calls for. Nothing is sent to the machine as a pointer, so
   * the press starts no drag, marquee or stroke.
   */
  const handleContextPress = useCallback(
    (point: Point) => {
      notifyActivity();
      pasteTargetRef.current = null;
      // Commit an open text editor first, as a left press does, so the commit
      // cannot land after the selection below and take it over.
      if (actorRef.getSnapshot().matches('editingText')) {
        leaveTextField();
      }
      leaveNameField();
      // So does a table cell's, which is open with the board otherwise idle.
      commitCell();
      // Nothing is selectable in view mode, so there is only the board's menu.
      if (viewMode) {
        setContextMenuTarget('canvas');
        return;
      }
      const press = contextPressAt(
        point,
        shownShapes,
        // Read through the actor: the commit above can have just changed it.
        actorRef.getSnapshot().context.selectedIds,
        spatialIndex,
        camera.zoom,
        lockedIds,
        hitMarginRef.current,
      );
      setActiveLock(null);
      if (press.select) actorRef.send({ type: 'SELECT_ALL', shapeIds: [...press.select] });
      setContextMenuTarget(press.target);
    },
    [
      actorRef,
      commitCell,
      viewMode,
      shownShapes,
      lockedIds,
      spatialIndex,
      camera.zoom,
      notifyActivity,
    ],
  );

  /**
   * Refused mid-gesture. A right-click during a drag or a stroke belongs to
   * that gesture, and the menu's modal layer would take the pointer from it
   * halfway through. A touch long-press lands here too, since its press has
   * already started a gesture — so for now the menu is mouse and pen only.
   */
  const handleContextMenuOpenChange = useCallback(
    (open: boolean) => {
      // A flow playing has nothing on its board to offer.
      if (open && (flowOn || !actorRef.getSnapshot().matches('idle'))) return;
      setContextMenuOpen(open);
    },
    [actorRef, flowOn],
  );

  // Move to lists this workspace's boards, which the switcher has already
  // fetched for the rail. Moving itself waits on its own endpoint, so there is
  // no `onMove` yet and the rows read "Soon".
  const moveToBoards: MoveToBoards | null =
    boardSwitcher.available && boardSwitcher.workspaceId
      ? {
          workspaceName:
            boardSwitcher.workspaces?.find(
              (workspace) => workspace.id === boardSwitcher.workspaceId,
            )?.name ?? null,
          currentBoardId: boardId,
          boards: liveBoards(boardSwitcher.boardsFor(boardSwitcher.workspaceId)),
        }
      : null;

  /** Writes everything being dragged to `dx`, `dy` from where it was picked up. */
  const placeDragged = useCallback(
    (dx: number, dy: number) => {
      const redrawingArrows = boundArrowsRef.current.size > 0 || detourZonesRef.current.length > 0;
      const updates: ShapeUpdate[] = [];
      for (const [id, origin] of Object.entries(dragOriginsRef.current)) {
        const moved = { x: origin.x + dx, y: origin.y + dy };
        updates.push({ id, patch: moved });
        if (redrawingArrows) {
          gestureShapesRef.current.set(id, { ...origin, ...moved });
        }
      }
      // One write for the lot, rather than one per shape: each write asks
      // the document what is locked, and a frame full of shapes is a lot of
      // asking for every frame of a drag.
      doc.updateShapes(updates, { allowLocked: carriedLockedRef.current });
      // After the shapes have moved, not before: an arrow works out where to
      // stop from where the shapes it is attached to are now.
      if (redrawingArrows) {
        settleGestureArrows(doc, gestureShapesRef.current, boundArrowsRef.current, {
          moving: new Set(Object.keys(dragOriginsRef.current)),
          zones: detourZonesRef.current,
        });
      }
    },
    [doc],
  );
  const placeDraggedRef = useRef(placeDragged);
  placeDraggedRef.current = placeDragged;

  /** Draws everything being dragged at `dx`, `dy`, ahead of the document. */
  const [dragPreview] = useState(createDragPreview);
  const previewDragged = useCallback(
    (dx: number, dy: number) => {
      const shown = new Map<string, Partial<Shape>>();
      const redrawingArrows = boundArrowsRef.current.size > 0;
      for (const [id, origin] of Object.entries(dragOriginsRef.current)) {
        const moved = { x: origin.x + dx, y: origin.y + dy };
        shown.set(id, moved);
        if (redrawingArrows) {
          gestureShapesRef.current.set(id, { ...origin, ...moved });
        }
      }
      if (redrawingArrows) {
        for (const [id, geometry] of boundArrowGeometry(
          gestureShapesRef.current,
          boundArrowsRef.current,
        )) {
          shown.set(id, geometry);
        }
      }
      dragPreview.set(shown);
    },
    [dragPreview],
  );

  /**
   * A drag follows the pointer on a spring rather than jumping to it, so the
   * selection flows after the hand instead of stepping with every pointer
   * event. `target` is where the pointer says it should be; `shown` is where
   * it is drawn, and closes on the target a frame at a time; `written` is
   * where the document last had it.
   *
   * The frames in between are drawn from the drag preview, which only the
   * canvases listen to; the document — and with it the rest of the editor
   * and everyone else on the board — catches up every `DRAG_WRITE_MS`. A
   * drag carrying an embed writes every frame instead: its page is a DOM
   * layer that only follows the document.
   */
  const dragFollowRef = useRef<{
    target: Point;
    shown: Point;
    written: Point | null;
    writtenAt: number;
    velocity: Point;
    frame: number;
    last: number;
    preview: boolean;
  } | null>(null);
  const reduceMotionRef = useRef(reduceMotion);
  reduceMotionRef.current = reduceMotion;

  const stepDragFollow = useCallback(
    (now: number) => {
      const follow = dragFollowRef.current;
      if (!follow) return;
      // A dropped frame is caught up in one step, not replayed: a long pause
      // would otherwise send the selection flying past the pointer.
      const dt = Math.min((now - follow.last) / 1000, 1 / 20);
      follow.last = now;
      const axis = (shown: number, velocity: number, target: number) => {
        // Critically damped: as quick as it can be without overshooting.
        const offset = shown - target;
        const carry = velocity + DRAG_SPRING * offset;
        const decay = Math.exp(-DRAG_SPRING * dt);
        return {
          at: target + (offset + carry * dt) * decay,
          velocity: (velocity - DRAG_SPRING * carry * dt) * decay,
        };
      };
      const x = axis(follow.shown.x, follow.velocity.x, follow.target.x);
      const y = axis(follow.shown.y, follow.velocity.y, follow.target.y);
      const zoom = cameraRef.current.zoom;
      const resting =
        Math.hypot(x.at - follow.target.x, y.at - follow.target.y) * zoom < 0.25 &&
        Math.hypot(x.velocity, y.velocity) * zoom < 10;
      follow.shown = resting ? { ...follow.target } : { x: x.at, y: y.at };
      follow.velocity = resting ? { x: 0, y: 0 } : { x: x.velocity, y: y.velocity };
      const { x: dx, y: dy } = follow.shown;
      if (!follow.preview || resting || now - follow.writtenAt >= DRAG_WRITE_MS) {
        placeDraggedRef.current(dx, dy);
        follow.written = follow.shown;
        follow.writtenAt = now;
      }
      if (follow.preview) previewDragged(dx, dy);
      follow.frame = resting ? 0 : requestAnimationFrame(stepDragFollow);
    },
    [previewDragged],
  );

  /** Sends the drag on its way to `dx`, `dy`; instant for whoever asked for less motion. */
  const followDrag = useCallback(
    (dx: number, dy: number) => {
      if (reduceMotionRef.current || prefersReducedMotion()) {
        dragFollowRef.current = null;
        placeDraggedRef.current(dx, dy);
        return;
      }
      const follow = (dragFollowRef.current ??= {
        target: { x: 0, y: 0 },
        shown: { x: 0, y: 0 },
        written: null,
        writtenAt: performance.now(),
        velocity: { x: 0, y: 0 },
        frame: 0,
        last: 0,
        preview: !Object.values(dragOriginsRef.current).some(isEmbed),
      });
      follow.target = { x: dx, y: dy };
      if (follow.frame === 0) {
        follow.last = performance.now();
        follow.frame = requestAnimationFrame(stepDragFollow);
      }
    },
    [stepDragFollow],
  );

  /**
   * Ends the follow with the selection exactly where the pointer put it, so
   * everything settled on release — frames joined, the undo step closed —
   * sees the shapes where they landed.
   */
  const finishDragFollow = useCallback(() => {
    const follow = dragFollowRef.current;
    dragFollowRef.current = null;
    if (!follow) return;
    cancelAnimationFrame(follow.frame);
    const { target, written } = follow;
    if (!written || written.x !== target.x || written.y !== target.y) {
      placeDraggedRef.current(target.x, target.y);
    }
    dragPreview.set(null);
  }, [dragPreview]);
  useEffect(() => () => cancelAnimationFrame(dragFollowRef.current?.frame ?? 0), []);

  const handlePointerMove = useCallback(
    (
      point: Point,
      screenPoint: Point,
      screenDelta: Point,
      altKey = false,
      snapOverride = false,
      shiftKey = false,
    ) => {
      lastCanvasPointRef.current = screenPoint;
      const draft = embedDraftRef.current;
      if (draft) {
        embedDraftRef.current = { from: draft.from, to: point };
        setEmbedDraft(embedDraftRef.current);
        return;
      }
      // A pen's eraser end is erasing, whatever the last render had in hand.
      const tool: Tool = eraserReturnRef.current ? 'eraser' : activeTool;

      if (tool === 'laser') {
        // Only while the button is down. A laser tracks the cursor the way a
        // real one does — it is off until you press it.
        laser.extend(point.x, point.y);
        return;
      }
      if (tool === 'comment' && isPlacingComment()) {
        followComment(point);
        return;
      }

      snapOverrideRef.current = snapOverride;
      const snapping = snappingActive(preferences.values.snapToObjects, snapOverride);
      const threshold = snapThreshold(camera.zoom);

      // Read before the move is sent, because what the machine is doing decides
      // whether the point it is sent should have been moved first. A shape
      // being drawn is sized from the pointer, so the only place to snap it is
      // on the way in.
      let movePoint = point;
      if (actorRef.getSnapshot().matches('drawingShape')) {
        // Cleared as well as set, so letting the override key go mid-gesture
        // takes the guides down with it rather than leaving the last ones up.
        const result = snapping ? snapForPointer(point, activeTool) : NO_SNAP;
        movePoint = { x: point.x + result.dx, y: point.y + result.dy };
        showSnapGuides(result.guides);
      }

      actorRef.send({ type: 'POINTER_MOVE', point: movePoint, screenDelta });

      const snap = actorRef.getSnapshot();

      // Where the end under the pointer would attach, shown while it moves.
      let hint: BindingHint | null = null;
      const drawn = snap.context.newElement;
      if (snap.matches('drawingShape') && drawn && isArrow(drawn) && bindArrowsRef.current) {
        hint = bindingHintAt(arrowEndsAttached(drawn, shapes), drawn.points.length - 1, shapes);
      }

      if (snap.matches('erasing')) {
        // Test the span the pointer just swept, not where it landed: between
        // two events the cursor can jump clean over a shape.
        const from = lastErasePointRef.current ?? point;
        lastErasePointRef.current = point;
        const ids = shapesIntersectingSegment(
          pickableShapes,
          spatialIndex,
          [
            [from.x, from.y],
            [point.x, point.y],
          ],
          camera.zoom,
        );
        if (ids.length > 0) {
          actorRef.send({ type: 'ERASE_MARK', ids, restore: altKey });
        }
      }

      const topicGrab = topicDragRef.current;
      if (snap.matches('draggingSelection') && topicGrab) {
        // A press that wobbles is still a click: nothing lands until the
        // pointer has really gone somewhere.
        const start = pointerDownWorldRef.current;
        const travelled = start
          ? Math.hypot(point.x - start.x, point.y - start.y) * camera.zoom
          : 0;
        const drop = travelled > 4 ? mindMapDropAt(shownShapes, topicGrab.id, point) : null;
        topicGrab.drop = drop;
        setTopicDrag({ id: topicGrab.id, point, grab: topicGrab.grab, drop });
      }

      if (snap.matches('draggingSelection') && pointerDownWorldRef.current) {
        let dx = point.x - pointerDownWorldRef.current.x;
        let dy = point.y - pointerDownWorldRef.current.y;
        const origins = Object.values(dragOriginsRef.current);

        if (snapping && origins.length > 0) {
          // Everything is measured where the selection would land unsnapped:
          // the shapes have not moved yet, so their own geometry is a drag
          // behind and has to be carried forward by the same offset.
          const start = origins
            .map((origin) => shapeBounds(origin))
            .reduce((all, one) => unionRect(all, one));
          const bounds: Rect = { ...start, x: start.x + dx, y: start.y + dy };
          const points = dragSnapPoints(origins, start, preferences.values.snapToMidpoints).map(
            (snapPoint) => ({ x: snapPoint.x + dx, y: snapPoint.y + dy }),
          );

          const result = resolveSnap({
            bounds,
            points,
            targets: snapTargetsRef.current,
            threshold,
          });
          dx += result.dx;
          dy += result.dy;
          showSnapGuides(result.guides);
        } else {
          showSnapGuides(EMPTY_GUIDES);
          // With nothing else to line up with, a note held near a free spot
          // beside another settles into it.
          const held = noteSpotsRef.current;
          const nudge = held
            ? nudgeIntoSpot(
                { x: held.note.x + dx, y: held.note.y + dy },
                held.spots,
                NOTE_SPOT_RADIUS / camera.zoom,
              )
            : null;
          if (nudge) {
            dx += nudge.dx;
            dy += nudge.dy;
          }
        }

        followDrag(dx, dy);
      }

      const turning = resizeOriginRef.current;
      if (snap.matches('rotatingSelection') && turning) {
        // The handle follows the pointer round the shape's middle: it stands
        // straight above it, so the pointer's own angle is a quarter turn on.
        const centre = rectCentre(shapeBox(turning));
        const pointed = Math.atan2(point.y - centre.y, point.x - centre.x) + Math.PI / 2;
        const rotation = normalizeAngle(snapRotation(pointed, shiftKey, snapping));
        if (rotation !== turnedToRef.current) {
          turnedToRef.current = rotation;
          doc.updateShape(turning.id, { rotation });
          if (boundArrowsRef.current.size > 0 || detourZonesRef.current.length > 0) {
            gestureShapesRef.current.set(turning.id, { ...turning, rotation });
            settleGestureArrows(doc, gestureShapesRef.current, boundArrowsRef.current, {
              moving: new Set([turning.id]),
              zones: detourZonesRef.current,
            });
          }
        }
      }

      const vertexOrigin = vertexOriginRef.current;
      const vertexGrab = snap.context.vertexGrab;
      if (
        snap.matches('draggingVertex') &&
        pointerDownWorldRef.current &&
        vertexOrigin &&
        vertexGrab?.segment &&
        hasPointHandles(vertexOrigin)
      ) {
        // The run slides with the pointer, and the arrow keeps the shape it
        // has been given from then on: its route is no longer worked out.
        const slid = withSegmentMoved(
          vertexOrigin,
          vertexGrab.index,
          point.x - pointerDownWorldRef.current.x,
          point.y - pointerDownWorldRef.current.y,
        );
        vertexReleasedRef.current = true;
        doc.updateShape(vertexOrigin.id, {
          x: slid.x,
          y: slid.y,
          points: slid.points,
          routeFixed: true,
        } as Partial<Shape>);
      } else if (
        snap.matches('draggingVertex') &&
        pointerDownWorldRef.current &&
        vertexOrigin &&
        vertexGrab &&
        hasPointHandles(vertexOrigin)
      ) {
        const from = vertexOrigin.points[vertexGrab.index]!;
        let x = vertexOrigin.x + from[0] + (point.x - pointerDownWorldRef.current.x);
        let y = vertexOrigin.y + from[1] + (point.y - pointerDownWorldRef.current.y);

        if (snapping) {
          // One point moves, so there is one point to line up and no box to
          // fit into a gap. Its own shape is not a target — that was left out
          // when the targets were measured — so an end cannot snap to the line
          // it is the end of.
          const result = resolveSnap({
            bounds: { x, y, width: 0, height: 0 },
            points: [{ x, y }],
            targets: snapTargetsRef.current,
            threshold,
            gaps: false,
          });
          x += result.dx;
          y += result.dy;
          showSnapGuides(result.guides);
        } else {
          showSnapGuides(EMPTY_GUIDES);
        }

        let moved = withHandlePointMoved(vertexOrigin, vertexGrab.index, x, y);
        const index = vertexGrab.index;
        const reattached =
          isArrow(moved) && bindArrowsRef.current ? reattachArrowEnd(moved, index, shapes) : null;
        if (reattached) hint = bindingHintAt(reattached, index, shapes);
        // An elbow arrow's end is dragged with its route following it, round
        // into the side of whatever it is over.
        if (isArrow(moved) && moved.arrowType === 'elbow') {
          moved = withElbowRoute(reattached ?? moved, shapesByIdOf(shapes));
        }
        const geometry = {
          x: moved.x,
          y: moved.y,
          points: moved.points,
          // An end dragged away routes the arrow afresh, hand-shaped or not.
          ...(isArrow(vertexOrigin) && vertexOrigin.routeFixed && { routeFixed: false }),
        };

        // The attachment is let go on the first move rather than on the press,
        // so that clicking an end without moving it leaves the arrow attached
        // to what it was attached to. Written once: every frame after this one
        // is geometry alone, and a board with other people on it feels every
        // needless write.
        const releasing = !vertexReleasedRef.current && isArrow(vertexOrigin);
        vertexReleasedRef.current = true;

        doc.updateShape(
          vertexOrigin.id,
          (releasing
            ? {
                ...geometry,
                startBinding: vertexOrigin.startBinding,
                endBinding: vertexOrigin.endBinding,
              }
            : geometry) as Partial<Shape>,
        );
      }

      if (
        snap.matches('resizingSelection') &&
        pointerDownWorldRef.current &&
        resizeOriginRef.current
      ) {
        let dx = point.x - pointerDownWorldRef.current.x;
        let dy = point.y - pointerDownWorldRef.current.y;
        const originalShape = resizeOriginRef.current;
        const handle = snap.context.resizeHandle;
        if (handle !== null) {
          if (snapping && resizeCanSnap(originalShape, handle)) {
            // Measured on the box the unsnapped drag produces, then the whole
            // resize is redone with the correction folded into the drag. Going
            // through the same function twice rather than adjusting the result
            // keeps every rule it enforces — the minimum size, the anchored
            // opposite corner — applying to what actually lands.
            const dragged = shapeBounds(resizeShape(originalShape, handle, dx, dy));
            // The mirrored handle once the box has turned inside out, so the
            // edges offered up are the ones the drag is actually moving.
            const { points, axes } = resizeSnapPoints(
              dragged,
              resizeSnapHandle(originalShape, handle, dx, dy),
            );
            const result = resolveSnap({
              bounds: dragged,
              points,
              targets: snapTargetsRef.current,
              threshold,
              axes,
              // A resize moves one edge, not the shape, so an offer to shift the
              // whole of it into a gap is not one this gesture can take.
              gaps: false,
            });
            dx += result.dx;
            dy += result.dy;
            showSnapGuides(result.guides);
          } else {
            showSnapGuides(EMPTY_GUIDES);
          }
          // Never smaller than its words need.
          const resized = resizeShape(originalShape, handle, dx, dy, (drawn) =>
            isTextContainer(drawn) ? fitShapeToText(drawn) : drawn,
          );
          if (isTable(resized)) {
            // Only where it is and how big its rows and columns are: somebody
            // may be filling it in or adding to it at the same time.
            const now = doc.getShapes().find((it) => it.id === resized.id);
            if (now && isTable(now))
              doc.updateShape(now.id, tablePatch(now, withSizesOf(now, resized)));
          } else {
            doc.updateShape(originalShape.id, resized);
          }
          if (boundArrowsRef.current.size > 0 || detourZonesRef.current.length > 0) {
            gestureShapesRef.current.set(resized.id, resized);
            settleGestureArrows(doc, gestureShapesRef.current, boundArrowsRef.current, {
              moving: new Set([resized.id]),
              zones: detourZonesRef.current,
            });
          }
        }
      }

      showBindingHint(hint);
    },
    // The unlocked shapes, the index and the zoom feed the eraser hit-test;
    // omitting them freezes this callback on the first render's empty document.
    // The whole board feeds the arrow-end hint, which looks for what the end is
    // over by the rules release follows.
    [
      followDrag,
      actorRef,
      activeTool,
      laser,
      isPlacingComment,
      followComment,
      doc,
      shapes,
      shownShapes,
      pickableShapes,
      spatialIndex,
      camera.zoom,
      preferences.values.snapToObjects,
      preferences.values.snapToMidpoints,
      snapForPointer,
      showSnapGuides,
      showBindingHint,
    ],
  );

  /**
   * One frame of a drag held against the edge of the canvas.
   *
   * Two things have to happen and the order matters. The camera moves first;
   * then the gesture is re-run against where the pointer now is in the world.
   * Every drag here measures itself from the world point under the pointer, and
   * moving the board moves that point even though the pointer itself has not
   * stirred — so without the second half the view would scroll away and leave
   * the shape behind.
   */
  const handleEdgeScroll = useCallback(
    (dx: number, dy: number) => {
      follow.notifyUserCameraInput();
      // PAN_BY carries the screen delta of a gesture and moves the camera
      // against it, so that the board follows your hand. This is the camera's
      // own movement rather than a hand to follow, and so goes in negated.
      actorRef.send({ type: 'PAN_BY', dx: -dx, dy: -dy });

      const screenPoint = lastCanvasPointRef.current;
      if (!screenPoint) return;
      // Read back out of the machine rather than from the rendered `camera`,
      // which is a React state update behind the pan just sent.
      const { camera: moved } = actorRef.getSnapshot().context;
      // The modifiers come from the last real pointer event rather than from
      // the defaults: no event is arriving to report them, and letting them
      // fall back to "not held" would take the snap override off — and arrow
      // binding back on — under a key the user is still holding down.
      handlePointerMove(
        { x: screenPoint.x / moved.zoom + moved.x, y: screenPoint.y / moved.zoom + moved.y },
        screenPoint,
        NO_SCREEN_DELTA,
        false,
        snapOverrideRef.current,
      );
    },
    [actorRef, follow, handlePointerMove],
  );

  // Not gated on `readOnly`. Read-only is enforced on the document, not on the
  // gesture, so a viewer can still pull a marquee — and this only moves a
  // camera they are already free to move.
  useEdgeScroll({
    active: isReachingGesture && preferences.values.edgeScrolling,
    width,
    height,
    pointRef: lastCanvasPointRef,
    onScroll: handleEdgeScroll,
  });

  /**
   * The pointer the select tool shows at `point`: a two-way arrow on the
   * single selected shape's outline, where a press resizes it, and the
   * four-way one over anything a press would pick up and move. Held for the
   * whole of a gesture, so the pointer does not flicker as it leaves the edge
   * it is dragging.
   */
  const selectCursorAt = useCallback(
    (point: Point | null): string | null => {
      if (!point || activeTool !== 'select' || readOnly) return null;
      const snap = actorRef.getSnapshot();
      if (snap.matches('rotatingSelection')) return ROTATE_CURSOR;
      if (snap.matches('resizingSelection')) {
        const handle = snap.context.resizeHandle;
        const origin = resizeOriginRef.current;
        return handle === null ? null : resizeCursorFor(handle, origin ?? undefined);
      }
      // Lines and arrows keep the plain pointer, over them and while they
      // are dragged: they are edited by their points, not moved like a box.
      if (snap.matches('draggingSelection')) {
        const dragged = Object.values(dragOriginsRef.current);
        return dragged.length > 0 && dragged.every(hasPointHandles) ? null : 'move';
      }
      if (!snap.matches('idle')) return null;

      if (selectedIds.length === 1 && !lockedIds.has(selectedIds[0]!)) {
        const selected = shapes.find((s) => s.id === selectedIds[0]);
        if (selected && !hasPointHandles(selected)) {
          if (hitTestRotateHandle(selected, point.x, point.y, camera.zoom)) return ROTATE_CURSOR;
          const handle = hitTestHandles(selected, point.x, point.y, camera.zoom);
          if (handle !== null) return resizeCursorFor(handle, selected);
        }
      }
      const hit = hitTest(pickableShapes, spatialIndex, point.x, point.y, camera.zoom, {
        margin: HIT_MARGIN,
        selectedIds,
      });
      return hit && !hasPointHandles(hit) ? 'move' : null;
    },
    [
      activeTool,
      readOnly,
      actorRef,
      selectedIds,
      lockedIds,
      shapes,
      camera.zoom,
      pickableShapes,
      spatialIndex,
    ],
  );

  /**
   * Every pointer position over the board, pressed or not.
   *
   * Two things want it: collaborators, who are shown where your pointer is,
   * and the handles that make a new point — those are drawn only once the
   * pointer has found one, and finding one is something you do before you
   * press anything, which is why this cannot live in the move handler.
   */
  const handlePointerHover = useCallback(
    (point: Point | null) => {
      setCursor(point);
      setHoveredEmbedId(point ? embedMiddleAt(point) : null);

      const onlySelected =
        point && activeTool === 'select' && selectedIds.length === 1
          ? shapes.find((s) => s.id === selectedIds[0])
          : undefined;
      setHoveredHandleId(
        onlySelected && hasPointHandles(onlySelected)
          ? (shapeHandleAt(onlySelected, point!.x, point!.y, camera.zoom)?.id ?? null)
          : null,
      );
      setSelectCursor(selectCursorAt(point));
    },
    [setCursor, activeTool, selectedIds, shapes, camera.zoom, embedMiddleAt, selectCursorAt],
  );

  /**
   * A pen pressed onto the screen itself puts pen mode on, every time it is
   * off: from then on a finger moves the board rather than drawing on it. The
   * button that shows at the top left while it is on turns it off again, until
   * the pen is next pressed down.
   */
  useBoardItemTouchGuard(containerRef, preferences.values.penMode);
  const penModeOn = preferences.values.penMode;
  const { set: setPreference } = preferences;
  const handlePenDetected = useCallback(() => {
    if (!penModeOn) setPreference('penMode', true);
  }, [penModeOn, setPreference]);
  const exitPenMode = useCallback(() => setPreference('penMode', false), [setPreference]);

  const handlePointerUp = useCallback(
    (point: Point, screenPoint: Point) => {
      // Before anything else reads the board: a drag still catching up lands
      // where the pointer let it go.
      finishDragFollow();
      // A press on a locked shape that came up where it went down was a
      // click on it: the padlock goes up over whatever is holding it locked.
      const lockPress = lockPressRef.current;
      lockPressRef.current = null;
      if (
        lockPress &&
        Math.hypot(screenPoint.x - lockPress.at.x, screenPoint.y - lockPress.at.y) <=
          LOCK_CLICK_SLOP
      ) {
        setActiveLock(lockSourcesOf([lockPress.id], shapes));
      }

      const cellPress = cellPressRef.current;
      cellPressRef.current = null;
      if (
        cellPress &&
        Math.hypot(screenPoint.x - cellPress.at.x, screenPoint.y - cellPress.at.y) <=
          LOCK_CLICK_SLOP
      ) {
        selectCell(cellPress.tableId, cellPress.row, cellPress.column);
      }

      // Before anything that can return early. A frame of edge scrolling can
      // still be queued behind this, and letting it read where the pointer was
      // would carry the board on after the gesture that asked for it ended.
      lastCanvasPointRef.current = null;
      const tool: Tool = eraserReturnRef.current ? 'eraser' : activeTool;

      if (tool === 'laser') {
        laser.end();
        setLasering(false);
        return;
      }
      if (tool === 'comment' && isPlacingComment()) {
        // Where the button comes up is where the pin goes: on the shape under
        // it, or on the board.
        settleComment(point, commentTargetAt(point, shownShapes, spatialIndex, camera.zoom));
        return;
      }
      const bucketPress = bucketPressRef.current;
      bucketPressRef.current = null;
      if (bucketPress) {
        pourBucket(bucketPress);
        return;
      }

      const snap = actorRef.getSnapshot();
      const draggedVertex = snap.matches('draggingVertex') && vertexReleasedRef.current;
      const wasInteracting =
        snap.matches('draggingSelection') ||
        snap.matches('resizingSelection') ||
        snap.matches('rotatingSelection') ||
        draggedVertex;

      // An end dropped on a shape takes hold of it, and one dropped on nothing
      // stays let go. Decided on release rather than during the drag for the
      // same reason a freshly drawn arrow is: it is where an end comes to rest
      // that says what it is pointing at.
      if (
        draggedVertex &&
        vertexOriginRef.current &&
        bindArrowsRef.current &&
        !snap.context.vertexGrab?.segment
      ) {
        const current = doc.getShapes();
        const dragged = current.find((s) => s.id === vertexOriginRef.current!.id);
        const grabbed = snap.context.vertexGrab?.index ?? -1;
        if (dragged && isArrow(dragged)) {
          // An elbow arrow's route may have gained or lost bends on the way,
          // so its far end is wherever its last point now is.
          const index =
            dragged.arrowType === 'elbow' && grabbed > 0 ? dragged.points.length - 1 : grabbed;
          const rebound = reattachArrowEnd(dragged, index, current);
          doc.updateShape(dragged.id, {
            startBinding: rebound.startBinding,
            endBinding: rebound.endBinding,
          } as Partial<Shape>);
          settleBoundArrowsInDocument(doc, new Set([dragged.id]));
        }
      }

      // Membership settles on release, not during the gesture: recomputing it
      // every pointer move would write a change to the document each time a
      // shape crossed an edge, and a shape dragged across a frame on its way
      // somewhere else would join and leave it on the wire.
      if (wasInteracting) {
        const current = doc.getShapes();
        // Never a frame — a frame is resized, not edited point by point — so
        // the membership question below stays the ordinary one.
        const resized = resizeOriginRef.current ?? vertexOriginRef.current;
        const resizedFrame =
          resized && isFrame(resized)
            ? current.find((s): s is FrameShape => s.id === resized.id && isFrame(s))
            : undefined;

        // Three gestures, and the frame resize is the odd one out. A drag and
        // a shape resize both move a shape past frames that stayed still, so
        // both ask the ordinary question of whatever changed. Resizing a
        // frame is the reverse — the frame's own edges sweep across shapes
        // that stayed still — so it asks about the frame's contents instead.
        //
        // A resize leaves `dragOriginsRef` empty, which is why the resized
        // shape has to be named here: without it, resizing a shape out of a
        // frame would leave it a member of a frame it is no longer in.
        const changes = resizedFrame
          ? membershipAfterResize(resizedFrame, current)
          : assignmentsAfterMove(
              resized ? [resized.id] : Object.keys(dragOriginsRef.current),
              current,
            );

        for (const { id, frameId } of changes) {
          doc.updateShape(id, { frameId });
        }
        if (changes.length > 0) {
          for (const id of membersHiddenByTheirFrame(doc.getShapes())) {
            doc.bringToFront(id);
          }
        }
      }

      // A topic let go somewhere it can go takes its place there, branch and
      // all, in one step.
      const topicGrab = topicDragRef.current;
      topicDragRef.current = null;
      setTopicDrag(null);
      if (topicGrab?.drop && snap.matches('draggingSelection')) {
        doc.breakUndoGroup();
        doc.updateShapes(topicDropPatches(doc.getShapes(), topicGrab.id, topicGrab.drop));
        doc.breakUndoGroup();
      }

      actorRef.send({ type: 'POINTER_UP', point });
      dragOriginsRef.current = {};
      noteSpotsRef.current = null;
      carriedLockedRef.current = EMPTY_IDS;
      resizeOriginRef.current = null;
      turnedToRef.current = null;
      vertexOriginRef.current = null;
      vertexReleasedRef.current = false;
      pointerDownWorldRef.current = null;
      lastErasePointRef.current = null;
      snapTargetsRef.current = NO_SNAP_TARGETS;
      boundArrowsRef.current = EMPTY_IDS;
      detourZonesRef.current = NO_ZONES;
      showSnapGuides(EMPTY_GUIDES);
      showBindingHint(null);

      // Break the undo group so the next drag/resize is a separate undo step
      if (wasInteracting) {
        doc.breakUndoGroup();
      }
    },
    [
      selectCell,
      finishDragFollow,
      actorRef,
      activeTool,
      laser,
      setLasering,
      isPlacingComment,
      settleComment,
      pourBucket,
      shapes,
      shownShapes,
      spatialIndex,
      camera.zoom,
      doc,
      showSnapGuides,
      showBindingHint,
    ],
  );

  /**
   * A touch the pencil took over from: a hand that reached the board first,
   * as it does when someone settles in to write. It is ended as a lift would
   * end it, so nothing it started is left half done, and then taken back —
   * every edit it made, and the tool and selection it changed.
   */
  const handlePointerAbandon = useCallback(
    (point: Point, screenPoint: Point) => {
      // A pour not meant — a pinch's first finger, a palm — is never poured.
      bucketPressRef.current = null;
      embedPressRef.current = null;
      selectionGapPressRef.current = null;
      embedDraftRef.current = null;
      setEmbedDraft(null);
      handlePointerUp(point, screenPoint);
      const press = touchPressRef.current;
      touchPressRef.current = null;
      if (!press) return;
      for (let top = doc.peekUndoItem(); top !== press.undoItem; top = doc.peekUndoItem()) {
        doc.undo();
        // Nothing came off, so nothing more will: a read-only board.
        if (doc.peekUndoItem() === top) break;
      }
      if (actorRef.getSnapshot().context.activeTool !== press.tool) {
        actorRef.send({ type: 'SELECT_TOOL', tool: press.tool });
      }
      const present = new Set(doc.getShapes().map((shape) => shape.id));
      actorRef.send({
        type: 'SELECT_ALL',
        shapeIds: press.selectedIds.filter((id) => present.has(id)),
      });
    },
    [actorRef, doc, handlePointerUp],
  );

  /** The system took the pointer away, which is no lift for a pour to come on. */
  const handlePointerCancel = useCallback(() => {
    bucketPressRef.current = null;
  }, []);

  /** A lift, and the tool put back if it was a pen's eraser end that lifted. */
  const handlePointerLift = useCallback(
    (point: Point, screenPoint: Point) => {
      handlePointerUp(point, screenPoint);

      // The box the embed will fill has been let go: the field for its link
      // opens beside it, and the tool goes back to select, its work done.
      const draft = embedDraftRef.current;
      if (draft) {
        embedDraftRef.current = null;
        setEmbedDraft(null);
        setEmbedPlacement({
          box: embedBoxFromDrag(draft.from, point, camera.zoom, MIN_EMBED_SIZE),
        });
        actorRef.send({ type: 'SELECT_TOOL', tool: 'select' });
        return;
      }

      // A click in the empty part of the selection's box is a click on the
      // board, and lets the selection go. Only a drag from there moves it.
      const gapPress = selectionGapPressRef.current;
      selectionGapPressRef.current = null;
      if (
        gapPress &&
        Math.hypot(screenPoint.x - gapPress.x, screenPoint.y - gapPress.y) <= LOCK_CLICK_SLOP
      ) {
        actorRef.send({ type: 'DESELECT' });
      }

      // A quick press that came up where it went down, still on the middle of
      // the same embed, was a click on it: its page takes the presses from
      // here, a moment later.
      const press = embedPressRef.current;
      embedPressRef.current = null;
      if (
        press &&
        performance.now() - press.at <= EMBED_CLICK_MAX_MS &&
        Math.hypot(screenPoint.x - press.screen.x, screenPoint.y - press.screen.y) <=
          EMBED_CLICK_MAX_TRAVEL &&
        embedMiddleAt(point) === press.id
      ) {
        embedActivationRef.current = window.setTimeout(
          () => setActiveEmbedId(press.id),
          EMBED_OPEN_DELAY_MS,
        );
      }

      const back = eraserReturnRef.current;
      if (!back) return;
      eraserReturnRef.current = null;
      actorRef.send({ type: 'SELECT_TOOL', tool: back });
    },
    [actorRef, handlePointerUp, embedMiddleAt, camera.zoom],
  );

  /**
   * Open a shape's words in the overlay: a text shape's text, an arrow's
   * label, or the words inside a box, an ellipse or a diamond. An arrow is
   * captioned rather than covered — the overlay opens in the break in its
   * line — and a shape's words are written in its middle, whether or not it
   * has any yet.
   */
  const startEditingWords = useCallback(
    (shape: Shape) => {
      if (isBlock(shape, 'date')) {
        // A date's words are written for it: what there is to change is the day.
        actorRef.send({ type: 'SELECT_ALL', shapeIds: [shape.id] });
        setDayPickerId(shape.id);
      } else if (isText(shape)) {
        const layout = shape.block ? textBlockLayout(shape as BlockShape) : null;
        actorRef.send({
          type: 'EDIT_TEXT_SHAPE',
          shapeId: shape.id,
          position: layout ? { x: layout.textX, y: layout.textY } : { x: shape.x, y: shape.y },
          existingText: shape.text,
        });
      } else if (isArrow(shape)) {
        actorRef.send({
          type: 'EDIT_TEXT_SHAPE',
          shapeId: shape.id,
          position: arrowLabelAnchor(shape),
          existingText: arrowLabelOf(shape),
        });
      } else if (isTextContainer(shape)) {
        const area = shapeBounds(shape);
        actorRef.send({
          type: 'EDIT_TEXT_SHAPE',
          shapeId: shape.id,
          position: { x: area.x + area.width / 2, y: area.y + area.height / 2 },
          existingText: shapeTextOf(shape),
        });
      }
    },
    [actorRef],
  );

  /**
   * Enter, with one shape selected that has words to write: open them. Says
   * whether it did, so the key is left alone for anything else.
   */
  const handleEditSelectedWords = useCallback((): boolean => {
    if (readOnly || selectedIds.length !== 1 || editableIds.length !== 1) return false;
    const shape = shapes.find((candidate) => candidate.id === selectedIds[0]);
    if (shape && isNote(shape)) {
      editNote(shape.id);
      return true;
    }
    if (shape && isTable(shape)) {
      if (activeTool !== 'select') return false;
      editCell(shape.id, pickedCell?.row ?? 0, pickedCell?.column ?? 0);
      return true;
    }
    if (!shape || !(isText(shape) || isArrow(shape) || isTextContainer(shape))) return false;
    startEditingWords(shape);
    return true;
  }, [
    readOnly,
    selectedIds,
    editableIds,
    shapes,
    startEditingWords,
    editNote,
    editCell,
    pickedCell,
    activeTool,
  ]);

  // Double-pressing a text shape (with any tool but the pencil) reopens it for
  // editing, and an arrow or a shape that can hold words opens them;
  // double-pressing anywhere else, with select in hand, starts a new text box
  // there.
  const handleDoubleClick = useCallback(
    (point: Point) => {
      // With the pencil in hand both presses were marks, a colon or two dots,
      // and each is already on the board. Opening the words, page or link
      // under them would take the pen away in the middle of writing.
      if (activeTool === 'freehand') return;
      // An embed's page takes the presses for anyone who can see it, viewers
      // and locked ones included: playing a video changes nothing on the board.
      const shown = hitTest(shownShapes, spatialIndex, point.x, point.y, camera.zoom, {
        margin: hitMarginRef.current,
      });
      if (shown && isEmbed(shown) && resolveEmbed(shown.url)) {
        setActiveEmbedId(shown.id);
        return;
      }
      // A link card is opened, in a tab of its own, as its badge opens it.
      const cardUrl = shown && isBookmark(shown) ? readBookmarkUrl(shown.url) : null;
      if (cardUrl) {
        window.open(cardUrl, '_blank', 'noopener,noreferrer');
        return;
      }

      if (readOnly) return;

      // Frame labels first. They sit above the frame in space that otherwise
      // belongs to the board, so nothing else is competing for the gesture —
      // but a shape standing just above a frame would win a plain hit test.
      // Neither a locked frame's name nor a locked shape's text opens: both
      // are edits, and a lock is there to keep them from happening.
      const labelled = frameLabelAt(framesIn(pickableShapes), point.x, point.y, camera.zoom);
      if (labelled) {
        // Selected as well as opened, so the frame being renamed is outlined
        // while its name is in the field. Editing a label with nothing marking
        // out which frame it belongs to reads as a box floating on the board.
        actorRef.send({ type: 'SELECT_ALL', shapeIds: [labelled.id] });
        setRenamingFrameId(labelled.id);
        return;
      }

      const hit = hitTest(pickableShapes, spatialIndex, point.x, point.y, camera.zoom, {
        margin: hitMarginRef.current,
      });
      if (hit && isText(hit)) {
        startEditingWords(hit);
        return;
      }

      if (hit && isTopic(hit)) {
        editTopic(hit.id);
        return;
      }

      if (hit && isNote(hit)) {
        editNote(hit.id);
        return;
      }

      if (hit && (isArrow(hit) || isTextContainer(hit))) {
        startEditingWords(hit);
        return;
      }

      if (hit && isTable(hit) && activeTool === 'select') {
        const at = tableCellAt(hit, point);
        if (!at) return;
        actorRef.send({ type: 'SELECT_ALL', shapeIds: [hit.id] });
        editCell(hit.id, at.row, at.column);
        return;
      }

      /**
       * Everything else the gesture can land on — bare board, the inside of a
       * frame, a line, an image — takes a new text box at the point pressed:
       * free text sitting at that point, which can be moved off afterwards
       * like any other.
       *
       * Select only. Under a drawing tool the two presses have each already
       * drawn something, and putting a text box on top of that is not what the
       * gesture meant; the text tool makes a box on a single press, so a second
       * would only stack another on the first.
       */
      if (activeTool !== 'select') return;
      actorRef.send({ type: 'START_TEXT_AT', point });
    },
    [
      actorRef,
      pickableShapes,
      shownShapes,
      spatialIndex,
      camera.zoom,
      readOnly,
      activeTool,
      editTopic,
      editNote,
      editCell,
      startEditingWords,
    ],
  );

  // Moving the view yourself ends a follow. You cannot be carried and steer at
  // the same time, and a chase that silently fights your scrolling feels broken
  // rather than deliberate.
  const handleWheelZoom = useCallback(
    (delta: number, anchor: Point, stepped: boolean) => {
      follow.notifyUserCameraInput();
      if (stepped) {
        zoomSmoothly(delta, anchor);
        return;
      }
      // A pinch is already a stream of small steps, and easing it would only
      // leave the board trailing the fingers.
      stopSmoothZoom();
      actorRef.send({ type: 'ZOOM_BY', delta, anchor });
    },
    [actorRef, follow, zoomSmoothly, stopSmoothZoom],
  );
  const handleWheelPan = useCallback(
    (dx: number, dy: number) => {
      follow.notifyUserCameraInput();
      actorRef.send({ type: 'PAN_BY', dx, dy });
    },
    [actorRef, follow],
  );
  const handleToolChange = useCallback(
    (tool: Tool) => {
      // The toolbar and the palette both drop these for a viewer; the keyboard
      // does not know to. Refused here rather than drawn and then refused by
      // the document, which would show the shape for a frame and take it back.
      if (readOnly && !VIEW_ONLY_TOOLS.has(tool)) return;
      if (viewMode && tool !== VIEW_MODE_TOOL) return;
      // A comment needs someone to sign it, and people to read it.
      if (local && tool === 'comment') {
        setSignUpReason('comment');
        return;
      }
      // Picking a tool goes back to editing.
      if (flowOn) exitFlow();
      setActiveLock(null);
      if (actorRef.getSnapshot().matches('editingText')) {
        leaveTextField();
      }
      leaveNameField();
      // So does a table cell's, which is open with the board otherwise idle.
      commitCell();
      cancelEmbedPlacement();
      // Any tool but the selection tool lets the selection go: what comes next
      // is drawing, pouring, erasing or pointing, never something done to the
      // shapes picked before. The style panel then shows what the tool will
      // make, rather than restyling a shape left selected behind it.
      const letGo = tool !== 'select';
      if (isPickerTool(tool)) {
        if (letGo) actorRef.send({ type: 'DESELECT' });
        if (tool === 'image') handlePickImage();
        // With the toolbar away there is nothing to open the menu or grid from.
        else if (tool === 'insert') setInsertOpen(!chromeHidden);
        else if (chromeHidden) insertTable({ columns: 3, rows: 3 });
        else setTableGridOpen(true);
        return;
      }
      // Picking up the comment tool with the pins hidden shows them: a pin
      // placed and not drawn would look like a comment that was lost.
      if (tool === 'comment' && !preferences.values.showComments) {
        preferences.set('showComments', true);
      }
      actorRef.send({ type: 'SELECT_TOOL', tool });
      if (letGo) actorRef.send({ type: 'DESELECT' });
    },
    [
      actorRef,
      handlePickImage,
      commitCell,
      insertTable,
      chromeHidden,
      readOnly,
      viewMode,
      preferences,
      local,
      cancelEmbedPlacement,
      flowOn,
      exitFlow,
    ],
  );
  /** The shapes tool taken up with an outline picked from its grid, which it then keeps. */
  const handlePickGeo = useCallback(
    (geo: GeoKind) => {
      actorRef.send({ type: 'SET_ITEM_STYLE', style: { geo } });
      handleToolChange('geo');
    },
    [actorRef, handleToolChange],
  );
  /**
   * A tool's letter. B again, with the bucket already in hand, steps it on to
   * its next colour rather than picking it up a second time — the quickest way
   * to colour areas in different colours one after another.
   */
  const handleToolKey = useCallback(
    (tool: Tool) => {
      const { activeTool: current, itemStyle: style } = actorRef.getSnapshot().context;
      if (tool === 'bucket' && current === 'bucket') {
        actorRef.send({
          type: 'SET_ITEM_STYLE',
          style: { fillColor: nextBucketColor(bucketFillColor(style.fillColor)) },
        });
        return;
      }
      handleToolChange(tool);
    },
    [actorRef, handleToolChange],
  );

  // The bucket's pipette: up while Alt is held with the bucket in hand, so a
  // colour already on the board can be picked up and poured elsewhere.
  const [pipetteOpen, setPipetteOpen] = useState(false);
  /** Where the pointer last was on the page, for the pipette's swatch to start at. */
  const pagePointerRef = useRef<{ x: number; y: number } | null>(null);
  const pipetteAvailable = activeTool === 'bucket' && !readOnly;
  useEffect(() => {
    if (!pipetteAvailable) {
      setPipetteOpen(false);
      return;
    }
    const track = (event: PointerEvent) => {
      pagePointerRef.current = { x: event.clientX, y: event.clientY };
    };
    const down = (event: KeyboardEvent) => {
      if (event.key !== 'Alt' || isTypingTarget(event.target)) return;
      // Kept from the browser, which would otherwise take the lone Alt to its
      // menu bar on the key's release.
      event.preventDefault();
      if (!event.repeat) setPipetteOpen(true);
    };
    const up = (event: KeyboardEvent) => {
      if (event.key !== 'Alt') return;
      event.preventDefault();
      setPipetteOpen(false);
    };
    // Alt let go in another window never comes back as a key up here.
    const away = () => setPipetteOpen(false);
    window.addEventListener('pointermove', track, { passive: true });
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', away);
    return () => {
      window.removeEventListener('pointermove', track);
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', away);
    };
  }, [pipetteAvailable]);
  const handlePipettePick = useCallback(
    (color: string) => actorRef.send({ type: 'SET_ITEM_STYLE', style: { fillColor: color } }),
    [actorRef],
  );
  const closePipette = useCallback(() => setPipetteOpen(false), []);

  // The same pipette for the colour picker, which holds what to do with the
  // colour. It is for the shapes and tool it was asked for, so it goes when
  // either changes.
  const [stylePick, setStylePick] = useState<((color: string) => void) | null>(null);
  const handlePickFromBoard = useCallback(
    (onPick: (color: string) => void) => setStylePick(() => onPick),
    [],
  );
  const closeStylePick = useCallback(() => setStylePick(null), []);
  useEffect(() => setStylePick(null), [selectedIds, activeTool, readOnly]);
  const getBoardCanvas = useCallback(
    () => editorRef.current?.querySelector<HTMLCanvasElement>('canvas[data-layer="board"]') ?? null,
    [],
  );

  const handleEscape = useCallback(() => {
    bucketPressRef.current = null;
    setActiveLock(null);
    setActiveEmbedId(null);
    cancelEmbedPlacement();
    actorRef.send({ type: 'ESCAPE' });
    // The comment, embed and bucket tools are put down by Escape, where the
    // drawing tools stay in hand: none leaves a half-drawn shape for the key
    // to be cancelling instead.
    const tool = actorRef.getSnapshot().context.activeTool;
    if (tool === 'comment' || tool === 'embed' || tool === 'bucket') {
      actorRef.send({ type: 'SELECT_TOOL', tool: 'select' });
    }
  }, [actorRef, cancelEmbedPlacement]);
  const handleSpaceDown = useCallback(() => actorRef.send({ type: 'SPACE_DOWN' }), [actorRef]);
  const handleSpaceUp = useCallback(() => actorRef.send({ type: 'SPACE_UP' }), [actorRef]);
  const handleZoomIn = useCallback(
    () => zoomSmoothly(1.2, { x: width / 2, y: height / 2 }),
    [zoomSmoothly, width, height],
  );
  const handleZoomOut = useCallback(
    () => zoomSmoothly(0.8, { x: width / 2, y: height / 2 }),
    [zoomSmoothly, width, height],
  );
  // Nothing to delete in a selection that is all locked — and sending the
  // delete would still let go of the selection, as if something had gone.
  const handleDelete = useCallback(() => {
    if (editableIds.length === 0) return;
    actorRef.send({ type: 'DELETE_SELECTED' });
  }, [actorRef, editableIds]);
  const handleSelectAll = useCallback(() => {
    // Nothing is selectable in view mode, by the keyboard any more than by
    // the pointer.
    if (viewMode) return;
    // Locked shapes are left out, as a marquee leaves them out.
    actorRef.send({ type: 'SELECT_ALL', shapeIds: pickableShapes.map((s) => s.id) });
  }, [actorRef, pickableShapes, viewMode]);
  // handleUndo/handleRedo are defined further down, with the open-file flow —
  // they have to know about the camera an open moved.

  const handleNudge = useCallback(
    (dx: number, dy: number) => {
      if (selectedIds.length === 0) return;
      doc.nudgeShapes(selectedIds, dx, dy);
      // Nudging is a move like any other, so the arrows attached to what moved
      // have to come along — a shape walked across the board by the arrow keys
      // would otherwise leave them behind.
      settleBoundArrowsInDocument(doc, new Set(selectedIds));
    },
    [doc, selectedIds],
  );

  const handleFlip = useCallback(
    (axis: FlipAxis) => {
      const snapshot = actorRef.getSnapshot();
      if (readOnly || !snapshot.matches('idle')) return;
      // Locked shapes stay as they are, and so do the comments pinned to them.
      const ids = snapshot.context.selectedIds.filter((id) => !lockedIds.has(id));
      flipSelection(doc, ids, axis, ({ reflected, center }) =>
        comments.store.mirrorPins(reflected, axis, center),
      );
    },
    [actorRef, doc, readOnly, comments.store, lockedIds],
  );
  const handleFlipHorizontal = useCallback(() => handleFlip('horizontal'), [handleFlip]);
  const handleFlipVertical = useCallback(() => handleFlip('vertical'), [handleFlip]);

  /**
   * Add or edit the link of the one shape selected, by opening the link box
   * as a field. Pressed again while it is open, it puts the cursor back in it.
   */
  const handleEditLink = useCallback(() => {
    const snapshot = actorRef.getSnapshot();
    if (readOnly || !snapshot.matches('idle')) return;
    const ids = snapshot.context.selectedIds;
    if (ids.length !== 1 || lockedIds.has(ids[0]!)) return;
    // An embed's link is the page it shows, so editing it changes that page,
    // in the window it was chosen in, rather than adding a second link.
    const shape = doc.getShapes().find((s) => s.id === ids[0]);
    if (shape && isEmbed(shape)) {
      setEmbedPlacement({ editingId: shape.id });
      return;
    }
    setLinkEditingId(ids[0]!);
    linkInputRef.current?.focus();
  }, [actorRef, doc, readOnly, lockedIds]);

  /**
   * Lock the selection, or unlock it when all of it is locked already.
   * Locking lets go of the selection — a locked shape is not one you go on
   * working on — and unlocking keeps it, ready to be worked on again.
   */
  const handleToggleLock = useCallback(() => {
    const snapshot = actorRef.getSnapshot();
    if (readOnly || !snapshot.matches('idle')) return;
    const ids = snapshot.context.selectedIds;
    const current = doc.getShapes();
    const { unlocking, updates } = lockToggleFor(ids, current, lockedShapeIds(current));
    if (updates.length === 0) return;
    doc.breakUndoGroup();
    doc.updateShapes(updates);
    doc.breakUndoGroup();
    setActiveLock(null);
    if (!unlocking) actorRef.send({ type: 'SELECT_ALL', shapeIds: [] });
  }, [actorRef, doc, readOnly]);

  /** Every lock on the board taken off, and what it freed selected to show what that was. */
  const handleUnlockAll = useCallback(() => {
    if (readOnly) return;
    const before = doc.getShapes();
    const freed = [...lockedShapeIds(before)];
    const updates = unlockAllUpdates(before);
    if (updates.length === 0) return;
    doc.breakUndoGroup();
    doc.updateShapes(updates);
    doc.breakUndoGroup();
    setActiveLock(null);
    actorRef.send({ type: 'SELECT_ALL', shapeIds: freed });
  }, [actorRef, doc, readOnly]);

  /** The padlock: what it stands for unlocked, and picked up ready to work on. */
  const handleUnlockFromPadlock = useCallback(() => {
    if (readOnly || !activeLock) return;
    doc.breakUndoGroup();
    doc.updateShapes(activeLock.map((id) => ({ id, patch: { locked: false } })));
    doc.breakUndoGroup();
    actorRef.send({ type: 'SELECT_ALL', shapeIds: [...activeLock] });
    setActiveLock(null);
  }, [actorRef, doc, readOnly, activeLock]);

  /**
   * Hide the selection, for everyone on the board, and let go of it: a shape
   * nobody can see cannot stay picked. Locked shapes too — hiding says
   * whether a shape is drawn, and leaves the shape itself as it was.
   */
  const handleHide = useCallback(() => {
    const snapshot = actorRef.getSnapshot();
    if (readOnly || !snapshot.matches('idle')) return;
    const ids = snapshot.context.selectedIds;
    if (ids.length === 0) return;
    doc.breakUndoGroup();
    doc.updateShapes(ids.map((id) => ({ id, patch: { hidden: true } })));
    doc.breakUndoGroup();
    setActiveLock(null);
    actorRef.send({ type: 'SELECT_ALL', shapeIds: [] });
  }, [actorRef, doc, readOnly]);

  /**
   * Every hidden shape shown again — the way back from Hide, there being no
   * list of hidden shapes to pick one from — and selected, so it is plain
   * what came back and where.
   */
  const handleShowAll = useCallback(() => {
    if (readOnly) return;
    const before = doc.getShapes();
    const revealed = [...hiddenShapeIds(before)];
    const updates = before
      .filter((shape) => shape.hidden === true)
      .map((shape) => ({ id: shape.id, patch: { hidden: false } }));
    if (updates.length === 0) return;
    doc.breakUndoGroup();
    doc.updateShapes(updates);
    doc.breakUndoGroup();
    setActiveLock(null);
    actorRef.send({ type: 'SELECT_ALL', shapeIds: revealed });
  }, [actorRef, doc, readOnly]);

  // A shape hidden while it is picked — by someone else on the board, or by
  // an undo — is let go of, as hiding it here would have.
  useEffect(() => {
    if (hiddenIds.size === 0) return;
    const kept = selectedIds.filter((id) => !hiddenIds.has(id));
    if (kept.length !== selectedIds.length) actorRef.send({ type: 'SELECT_ALL', shapeIds: kept });
  }, [hiddenIds, selectedIds, actorRef]);

  /** Store a link the box settled on — null takes it away — and close the field. */
  const handleSaveLink = useCallback(
    (id: string, link: string | null) => {
      setLinkEditingId((current) => (current === id ? null : current));
      const shape = doc.getShapes().find((s) => s.id === id);
      if (!shape || (shape.link ?? null) === link) return;
      // A step of its own in the history, never folded into a style change
      // made a moment before it.
      doc.breakUndoGroup();
      doc.updateShape(id, { link });
      doc.breakUndoGroup();
    },
    [doc],
  );

  const handleCancelLink = useCallback(() => setLinkEditingId(null), []);

  // The field belongs to the shape it was opened on. Selecting anything else,
  // or losing the right to edit, closes it.
  useEffect(() => {
    if (linkEditingId === null) return;
    if (readOnly || selectedIds.length !== 1 || selectedIds[0] !== linkEditingId) {
      setLinkEditingId(null);
    }
  }, [linkEditingId, readOnly, selectedIds]);

  // Add link leaves the cursor in the link field, rather than letting the menu
  // put it back on the board as it closes.
  const handleMenuCloseAutoFocus = useCallback((event: Event) => {
    if (!linkInputRef.current) return;
    event.preventDefault();
    linkInputRef.current.focus();
  }, []);

  const handleBringForward = useCallback(() => {
    doc.arrangeShapes(selectedIds, 'forward');
  }, [doc, selectedIds]);

  const handleSendBackward = useCallback(() => {
    doc.arrangeShapes(selectedIds, 'backward');
  }, [doc, selectedIds]);

  const handleBringToFront = useCallback(() => {
    doc.arrangeShapes(selectedIds, 'front');
  }, [doc, selectedIds]);

  const handleSendToBack = useCallback(() => {
    doc.arrangeShapes(selectedIds, 'back');
  }, [doc, selectedIds]);

  // Duplicate: clone selected shapes with 10px offset, auto-select the clones
  const handleDuplicate = useCallback(() => {
    if (selectedIds.length === 0) return;
    const current = doc.getShapes();

    // A frame copies with its contents, and lands clear of the original
    // rather than offset over it — so pressing duplicate repeatedly lays
    // frames out in a row instead of stacking them where none can be seen.
    const ids = withFrameMembers(withMindMapBranches(selectedIds, current), current);
    const newIds = doc.duplicateShapes(
      ids,
      duplicateOffsetFor(selectedIds, current),
      genId,
      noteAuthorRef.current,
    );

    if (newIds.length > 0) {
      // Only the copied frames, not their contents: selecting everything
      // would make the next duplicate measure the members too.
      const copies = new Set(newIds);
      const frames = doc
        .getShapes()
        .filter((shape) => copies.has(shape.id) && isFrame(shape))
        .map((shape) => shape.id);
      actorRef.send({ type: 'SELECT_ALL', shapeIds: frames.length > 0 ? frames : newIds });
    }
  }, [doc, selectedIds, actorRef]);

  // Zoom to 100% (identity zoom, centered on current viewport)
  const handleZoomTo100 = useCallback(() => {
    actorRef.send({
      type: 'SET_CAMERA',
      camera: {
        x: camera.x + (width / camera.zoom - width) / 2,
        y: camera.y + (height / camera.zoom - height) / 2,
        zoom: 1,
      },
    });
  }, [actorRef, camera, width, height]);

  // Zoom to fit all shapes
  // Fitted to what is drawn: a hidden shape far off would leave the board
  // zoomed out around empty space.
  /**
   * The camera that frames these shapes in the board as it measures right now.
   *
   * Measured at the moment of asking rather than from the size last kept,
   * which can lag a layout change around the board — and with no size to fit
   * into, the shapes would be framed into nothing and land in a corner at the
   * smallest zoom. A shape whose bounds are not numbers is left out rather
   * than allowed to throw the whole frame off.
   */
  const cameraFraming = useCallback(
    (target: readonly Shape[], fit?: { maxZoom?: number }) => {
      const finite = target.filter((shape) => {
        const b = shapeBounds(shape);
        return [b.x, b.y, b.width, b.height].every(Number.isFinite);
      });
      const rect = computeBoundingRect(finite);
      if (!rect) return null;
      const box = containerRef.current?.getBoundingClientRect();
      const viewport =
        box && box.width > 0 && box.height > 0
          ? { width: box.width, height: box.height }
          : { width, height };
      if (viewport.width <= 0 || viewport.height <= 0) return null;
      return fitRectToViewport(rect, viewport, fit);
    },
    [width, height],
  );

  const handleZoomToFit = useCallback(() => {
    const newCamera = cameraFraming(shownShapes);
    if (newCamera) actorRef.send({ type: 'SET_CAMERA', camera: newCamera });
  }, [actorRef, shownShapes, cameraFraming]);

  // Zoom to selection (falls back to zoom-to-fit if nothing selected)
  const handleZoomToSelection = useCallback(() => {
    const target =
      selectedIds.length > 0 ? shownShapes.filter((s) => selectedIds.includes(s.id)) : shownShapes;
    const newCamera = cameraFraming(target);
    if (newCamera) actorRef.send({ type: 'SET_CAMERA', camera: newCamera });
  }, [actorRef, shownShapes, selectedIds, cameraFraming]);

  // The way back to what is drawn, offered once all of it has been off the
  // screen for a moment. Not while words are being typed, which keeps the
  // view where the typing is.
  const backToContent = useBackToContent(
    shownShapes,
    camera,
    width,
    height,
    textEditingAt !== null || editingTextShapeId !== null,
  );
  const { dismiss: dismissBackToContent } = backToContent;
  /**
   * Glides back to the board's content: all of it framed, zoomed out as far
   * as it takes to fit and never further in than it was, or than 100%, so
   * coming back does not leap in close on a small drawing.
   */
  const handleBackToContent = useCallback(() => {
    dismissBackToContent();
    const next = cameraFraming(shownShapes, { maxZoom: Math.min(1, cameraRef.current.zoom) });
    if (next) glideCamera(next);
  }, [dismissBackToContent, cameraFraming, shownShapes, glideCamera]);

  // ── Slides ───────────────────────────────────────────────────────────────
  // Every frame standing in no other frame is a slide, in the order its
  // `slideIndex` gives. The panel lists them; nothing about it is saved but
  // the order and the frames' names, which are the board's.
  const [slidesOpen, setSlidesOpen] = useState(false);
  const [pickedSlideId, setPickedSlideId] = useState<string | null>(null);
  const slides = useMemo(() => slidesInOrder(shownShapes), [shownShapes]);
  const slidesShown = slidesOpen && !chromeHidden && !flowOn;
  // The slide selected on the board, or failing that the one picked last.
  const [slidesTab, setSlidesTab] = useState<SlidesTab>('slides');
  // The slide the selection is on — a slide picked on the board, or shapes all
  // standing on one — or failing that the one picked in the panel last.
  const activeSlideId = useMemo(() => {
    const isSlide = (id: string | null) => id !== null && slides.some((slide) => slide.id === id);
    if (selectedIds.length > 0) {
      const frames = frameIndex(framesIn(shownShapes));
      const byId = new Map(shownShapes.map((shape) => [shape.id, shape]));
      const on = new Set(
        selectedIds.map((id) => {
          if (isSlide(id)) return id;
          const shape = byId.get(id);
          return shape ? slideIdOf(shape, frames) : null;
        }),
      );
      const [only] = [...on];
      if (on.size === 1 && only !== undefined && isSlide(only)) return only;
    }
    return isSlide(pickedSlideId) ? pickedSlideId : null;
  }, [selectedIds, slides, shownShapes, pickedSlideId]);

  // How the active slide's shapes come in, and which of them are selected.
  const activeEntrances = useMemo(
    () => (activeSlideId ? slideEntrances(activeSlideId, shownShapes) : []),
    [activeSlideId, shownShapes],
  );
  const animationTargets = useMemo(() => {
    if (!activeSlideId) return [];
    const frames = frameIndex(framesIn(shownShapes));
    const chosen = new Set(selectedIds);
    return shownShapes.filter(
      (shape) =>
        chosen.has(shape.id) &&
        shape.id !== activeSlideId &&
        slideIdOf(shape, frames) === activeSlideId,
    );
  }, [activeSlideId, selectedIds, shownShapes]);
  // As wide as the row of buttons above it, from the left edge of the bar of
  // icons to the right edge of the share button, so the panel's sides line up
  // with that row's. Measured, since the row grows as people join.
  // The board's history stands in the same place, one or the other at a time.
  const historyShown = historyOpen && canSeeHistory && !chromeHidden && !flowOn;
  const sidePanelShown = slidesShown || historyShown;
  const [slidesWidth, setSlidesWidth] = useState(SLIDES_WIDTH);
  useLayoutEffect(() => {
    // Under an earlier version the row says less, being read-only; the width
    // it had is kept, so choosing one does not move the list.
    if (!sidePanelShown || lookingBack || phone || !editorRoot) return;
    const bar = editorRoot.querySelector<HTMLElement>('.cf-top-actions');
    const row = editorRoot.querySelector<HTMLElement>('.cf-top-right-dock');
    if (!bar || !row) return;
    const measure = () => {
      const left = bar.getBoundingClientRect();
      const right = row.getBoundingClientRect();
      // Stepped aside for the find bar: keep the width it had.
      if (left.width === 0 || right.width === 0) return;
      setSlidesWidth(
        Math.round(Math.min(SLIDES_MAX_WIDTH, Math.max(SLIDES_MIN_WIDTH, right.right - left.left))),
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(bar);
    observer.observe(row);
    return () => observer.disconnect();
  }, [sidePanelShown, lookingBack, phone, editorRoot]);

  // What the panel covers of the board: the right-hand side on a desktop
  // (the panel and its margins), the bottom on a phone, above the toolbar.
  const slidesCover = useMemo(
    () =>
      phone ? { right: 0, bottom: 304 } : { right: slidesWidth + SLIDES_MARGIN * 2, bottom: 0 },
    [phone, slidesWidth],
  );
  const slidesInset = slidesShown ? slidesCover : NO_INSET;

  const goToSlide = useCallback(
    (id: string) => {
      const slide = slides.find((candidate) => candidate.id === id);
      if (!slide) return;
      setPickedSlideId(id);
      glideCamera(slideCamera(frameBounds(slide), { width, height }, slidesInset));
    },
    [slides, glideCamera, width, height, slidesInset],
  );

  /**
   * A new slide after the last one, its size and on its line, named by its
   * number. Opens the panel and shows the slide, so it can be filled at once.
   */
  const addSlide = useCallback(() => {
    if (readOnly) return;
    const view = cameraRef.current;
    const inset = slidesCover;
    const centre = {
      x: view.x + Math.max(1, width - inset.right) / 2 / view.zoom,
      y: view.y + Math.max(1, height - inset.bottom) / 2 / view.zoom,
    };
    const rect = newSlideRect(slides, shapes, centre);
    const { slideIndex, updates } = newSlideIndex(slides);
    const slide = createFrame({
      id: genId(),
      ...rect,
      name: t('slides.defaultName', { number: slides.length + 1 }),
      slideIndex,
    });
    doc.breakUndoGroup();
    doc.batch(() => {
      if (updates.length > 0) {
        doc.updateShapes(
          updates.map(({ id, slideIndex: key }) => ({ id, patch: { slideIndex: key } })),
          { allowLocked: new Set(updates.map(({ id }) => id)) },
        );
      }
      doc.addShape(slide);
    });
    doc.breakUndoGroup();
    setSlidesOpen(true);
    setPickedSlideId(slide.id);
    glideCamera(slideCamera(frameBounds(slide), { width, height }, inset));
  }, [readOnly, slidesCover, width, height, slides, shapes, t, doc, glideCamera]);

  const savedTemplates = useSavedTemplates({
    userId,
    token: authToken,
    isGuest: user?.isGuest ?? true,
  });
  const [templatesOpen, setTemplatesOpen] = useState<false | 'pick' | 'save'>(false);
  const showSlideTemplates = useCallback(() => setTemplatesOpen('pick'), []);
  const showSaveSlides = useCallback(() => setTemplatesOpen('save'), []);
  const hideSlideTemplates = useCallback(() => setTemplatesOpen(false), []);

  /**
   * Put slides that come with something drawn on them on the board, after the
   * ones it has, in one undo step. Opens the panel on the first of the new slides.
   */
  const addDrawnSlides = useCallback(
    (drawn: readonly Shape[]) => {
      if (readOnly) return;
      const view = cameraRef.current;
      const inset = slidesCover;
      const centre = {
        x: view.x + Math.max(1, width - inset.right) / 2 / view.zoom,
        y: view.y + Math.max(1, height - inset.bottom) / 2 / view.zoom,
      };
      const copies = withFreshIds(drawn, genId);
      const { shapes: placed, updates } = placeTemplate(copies, slides, shapes, centre);
      const first = placed.find(isFrame);
      if (!first) return;
      doc.breakUndoGroup();
      doc.batch(() => {
        if (updates.length > 0) {
          doc.updateShapes(
            updates.map(({ id, slideIndex }) => ({ id, patch: { slideIndex } })),
            { allowLocked: new Set(updates.map(({ id }) => id)) },
          );
        }
        for (const shape of placed) doc.addShape(shape);
      });
      doc.breakUndoGroup();
      actorRef.send({ type: 'DESELECT' });
      setSlidesOpen(true);
      setSlidesTab('slides');
      setPickedSlideId(first.id);
      glideCamera(slideCamera(frameBounds(first), { width, height }, inset));
    },
    [readOnly, slidesCover, width, height, slides, shapes, doc, actorRef, glideCamera],
  );

  const addSlideTemplate = useCallback(
    (deck: readonly Shape[]) => {
      setTemplatesOpen(false);
      addDrawnSlides(deck);
    },
    [addDrawnSlides],
  );

  /** One slide laid out ready to fill in, the size of the last one, as a blank one is. */
  const addSlideLayout = useCallback(
    (layout: SlideLayout) => addDrawnSlides(layout.shapes(slides[slides.length - 1] ?? SLIDE_SIZE)),
    [addDrawnSlides, slides],
  );

  const renameSlide = useCallback(
    (id: string, name: string) => {
      if (readOnly) return;
      doc.breakUndoGroup();
      doc.updateShape(id, { name });
      doc.breakUndoGroup();
    },
    [readOnly, doc],
  );

  /**
   * A slide's speaker notes, written or cleared. Like its place in the order,
   * they aren't part of the frame's drawing, so a locked slide takes them too.
   */
  const setSlideNotes = useCallback(
    (id: string, notes: string) => {
      if (readOnly) return;
      doc.breakUndoGroup();
      doc.updateShapes([{ id, patch: { notes } }], { allowLocked: new Set([id]) });
      doc.breakUndoGroup();
    },
    [readOnly, doc],
  );

  /**
   * Move a slide. Its order isn't an edit of the frame's drawing, so a locked
   * slide moves as freely as any other.
   */
  const moveSlide = useCallback(
    (id: string, to: number) => {
      if (readOnly) return;
      const updates = slideMoveUpdates(slides, id, to);
      if (updates.length === 0) return;
      doc.breakUndoGroup();
      doc.updateShapes(
        updates.map(({ id: frameId, slideIndex }) => ({ id: frameId, patch: { slideIndex } })),
        { allowLocked: new Set(updates.map(({ id: frameId }) => frameId)) },
      );
      doc.breakUndoGroup();
    },
    [readOnly, slides, doc],
  );

  // From what is on screen: while a flow plays the panel is away, and asking
  // for it brings it back once the flow stops.
  const toggleSlides = useCallback(() => {
    setHistoryOpen(false);
    setSlidesOpen(!slidesShown);
  }, [slidesShown]);
  const closeSlides = useCallback(() => setSlidesOpen(false), []);

  // The AI panel keeps what is typed in it while an earlier version is looked at.
  const canDiagram = !readOnly || lookingBack;

  // A phone's word at the top of the screen that something worked, with the
  // obvious next step beside it.
  const [phoneBanner, setPhoneBanner] = useState<PhoneBannerMessage | null>(null);
  const bannerId = useRef(0);
  const showPhoneBanner = useCallback((text: string, action?: PhoneBannerMessage['action']) => {
    bannerId.current += 1;
    setPhoneBanner({ id: bannerId.current, text, action });
  }, []);
  const clearPhoneBanner = useCallback(() => setPhoneBanner(null), []);

  // ── Version history ──────────────────────────────────────────────────────
  const versions = useBoardVersions(boardId, historyShown);
  const showHistory = useCallback(() => {
    setSlidesOpen(false);
    setViewedVersion(null);
    setHistoryOpen(true);
  }, []);
  const closeHistory = useCallback(() => {
    setViewedVersion(null);
    setHistoryOpen(false);
  }, []);
  const leaveVersion = useCallback(() => setViewedVersion(null), []);
  const holdRestored = useRestoredVersion({
    doc,
    settings: flowSettings,
    scenarios: flowScenarios,
    readOnly,
    onRestored: (text) => {
      // As for a reset: whatever was selected or half-drawn may be gone.
      actorRef.send({ type: 'ESCAPE' });
      setRenamingFrameId(null);
      if (phone) {
        showPhoneBanner(t('ps.banner.versionRestored'), {
          label: t('ps.banner.undo'),
          run: handleUndo,
        });
        return;
      }
      const restored = doc.peekUndoItem();
      const id = showToast(text, undefined, { label: t('common.undo'), run: handleUndo });
      // Its Undo is for the restore alone, so it goes once that is no longer
      // the edit an undo would take back.
      const stop = doc.onUndoChange(() => {
        if (doc.peekUndoItem() === restored) return;
        stop();
        hideToast(id);
      });
    },
    onRefused: (text) => showToast(text, 'warn'),
  });
  const { refresh: refreshVersions, change: changeVersion } = versions;
  /** The version being named, or the board as it is while it is saved under a name. */
  const [namingVersion, setNamingVersion] = useState<NamingTarget | null>(null);
  const stopNaming = useCallback(() => setNamingVersion(null), []);
  /** The version a new board is being made of. */
  const [copyingVersion, setCopyingVersion] = useState<BoardVersion | null>(null);
  const stopCopying = useCallback(() => setCopyingVersion(null), []);
  const { listBoard, openBoard } = boardSwitcher;
  const versionCopied = useCallback(
    (board: BoardSummary, waiting: boolean) => {
      listBoard(board);
      // It opens where this one was being looked at: the drawing sits at the
      // same place on it, which is rarely where an unvisited board opens.
      const here = readCamera(boardId);
      if (here) storeCamera(board.id, here);
      // Stays up over the new board, which is the whole editor built again.
      showToast(t('history.copied', { name: board.title }));
      if (waiting) openBoard(board.id);
    },
    [boardId, listBoard, openBoard, showToast, t],
  );
  const saveCurrentVersion = useCallback(() => setNamingVersion('current'), []);
  /** Show a version as it is now named, in the list and over the board. */
  const versionNamed = useCallback(
    (version: BoardVersion | null) => {
      setNamingVersion(null);
      if (version) {
        changeVersion(version);
        setViewedVersion((viewed) => (viewed?.id === version.id ? version : viewed));
        return;
      }
      refreshVersions();
      if (phone) showPhoneBanner(t('history.saved'));
      else showToast(t('history.saved'));
    },
    [changeVersion, refreshVersions, phone, showPhoneBanner, showToast, t],
  );
  const removeVersionName = useCallback(
    (version: BoardVersion) => {
      nameVersion(boardId, version.id, null).then(versionNamed, (cause: unknown) =>
        showToast(tellingMessage(cause) ?? t('history.nameFailed'), 'warn'),
      );
    },
    [boardId, versionNamed, showToast, t],
  );
  const restoreVersion = useCallback(
    (version: BoardVersion, drawing: BoardVersionDrawing) => {
      holdRestored(version, drawing);
      setViewedVersion(null);
      if (phone) setHistoryOpen(false);
      else refreshVersions();
    },
    [holdRestored, phone, refreshVersions],
  );

  // Shapes shown coming in on the board as an effect is picked for them.
  const entrancePreview = useEntrancePreview(
    camera.zoom,
    reduceMotion || (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false),
  );
  const { play: playEntrance } = entrancePreview;

  /**
   * Give the selected shapes on the active slide an entrance, or take theirs
   * away. One undo step. Like the order of the slides, how a shape comes in
   * isn't an edit of its drawing, so a locked shape takes one too.
   */
  const setEntrance = useCallback(
    (effect: AppearEffect | 'none') => {
      if (readOnly || !activeSlideId) return;
      const ids = animationTargets.map((shape) => shape.id);
      const updates = appearEffectUpdates(activeSlideId, shapes, ids, effect);
      if (updates.length > 0) {
        doc.breakUndoGroup();
        doc.updateShapes(
          updates.map(({ id, appear }) => ({ id, patch: { appear } })),
          { allowLocked: new Set(updates.map(({ id }) => id)) },
        );
        doc.breakUndoGroup();
      }
      if (effect !== 'none') playEntrance(ids, effect);
    },
    [readOnly, activeSlideId, animationTargets, shapes, doc, playEntrance],
  );

  /** A shape to the step before or after its own. */
  const moveEntrance = useCallback(
    (id: string, direction: -1 | 1) => {
      if (readOnly || !activeSlideId) return;
      const updates = appearMoveUpdates(activeSlideId, shapes, id, direction);
      if (updates.length === 0) return;
      doc.breakUndoGroup();
      doc.updateShapes(
        updates.map(({ id: shapeId, appear }) => ({ id: shapeId, patch: { appear } })),
        { allowLocked: new Set(updates.map(({ id: shapeId }) => shapeId)) },
      );
      doc.breakUndoGroup();
    },
    [readOnly, activeSlideId, shapes, doc],
  );

  const selectOnBoard = useCallback(
    (id: string) => actorRef.send({ type: 'SELECT_ALL', shapeIds: [id] }),
    [actorRef],
  );

  // While the Animations tab is open, each animated shape's step on the board.
  const stepBadges = useMemo(() => {
    if (!slidesShown || slidesTab !== 'animations') return [];
    return slides.flatMap((slide) =>
      slideEntrances(slide.id, shownShapes).map(({ shape, rank }) => {
        const box = shapeBounds(shape);
        return { id: shape.id, rank, x: box.x, y: box.y };
      }),
    );
  }, [slidesShown, slidesTab, slides, shownShapes]);

  // Folded to the zoom level alone wherever the whole panel would reach the
  // toolbar centred beside it: the room is what is left of half the board
  // once half the toolbar, the panel's own inset and a gap are taken off.
  const zoomLayout = zoomPanelLayout({
    room:
      dockWidth === null
        ? Number.POSITIVE_INFINITY
        : (width - dockWidth) / 2 - ZOOM_PANEL_INSET - ZOOM_PANEL_GAP,
    boardWidth: width,
    history: !readOnly,
  });

  // --- edits that also move the viewport ------------------------------------
  /**
   * Opening a file and resetting the canvas both move the viewport as well as
   * the document, so undoing either has to move the viewport back. Without
   * this the board is restored where it always was while the camera stays
   * parked somewhere else — which looks like an empty canvas, and reads as an
   * undo that didn't work.
   *
   * The edits are held by identity rather than by position in the undo stack:
   * a handle only matches the edit it came from, so later edits (which discard
   * the redo stack anyway) can never be mistaken for it.
   *
   * One slot, holding the most recent such edit. Undoing back past it loses
   * the pairing and leaves the camera alone, which is the honest outcome —
   * there is no second camera to put back that this ref still knows about.
   */
  const viewEditRef = useRef<{
    undoItem: object | null;
    redoItem: object | null;
    before: Camera;
    after: Camera;
  } | null>(null);

  // Fit the camera to what was just loaded and drop the old selection, which
  // points at shapes the replace has already removed.
  const handleBoardFileLoaded = useCallback(
    (loaded: readonly Shape[]) => {
      actorRef.send({ type: 'SELECT_ALL', shapeIds: [] });

      // Read through the actor rather than the render-time value, so this is
      // the camera as it stands at the moment of the open.
      const before = actorRef.getSnapshot().context.camera;
      const rect = computeBoundingRect(loaded);
      const after = rect ? fitRectToViewport(rect, { width, height }, { maxZoom: 1 }) : before;
      if (rect) {
        actorRef.send({ type: 'SET_CAMERA', camera: after });
      }
      viewEditRef.current = {
        undoItem: doc.peekUndoItem(),
        redoItem: null,
        before,
        after,
      };
    },
    [actorRef, doc, width, height],
  );

  const fileHandleRef = useRef<FileSystemFileHandle | null>(null);

  const { openBoardFile, pendingReplace, confirmReplace, cancelReplace } = useOpenBoardFile({
    doc,
    shapeCount: shapes.length,
    genId,
    onLoaded: handleBoardFileLoaded,
    adoptImages: images.adoptImages,
    fileHandleRef,
    onNotice: showOpenNotice,
  });

  // The local board, brought into the account by signing in from it.
  useCarryLocalBoard({
    ready: !local && user !== null && !user.isGuest && !user.readOnly && !readOnly && boardSynced,
    boardId,
    owns: user?.role === 'owner',
    workspaceId: authToken ? decodeJwtWorkspaceId(authToken) : null,
    doc,
    title: t('local.carry.boardTitle'),
    addBoard: boardSwitcher.addBoard,
    openBoard: boardSwitcher.openBoard,
    adoptImages: images.adoptImages,
    onCarried: (carried) => {
      handleBoardFileLoaded(carried);
      showToast(t('local.carry.done'));
    },
    onShare: () => setShareOpen(true),
    onFailed: () =>
      setNotice({
        title: t('local.carry.failedTitle'),
        body: t('local.carry.failedBody'),
      }),
  });

  const { saveBoardFileToDisk } = useSaveBoardFile({
    shapes,
    boardName: boardTitle,
    fileHandleRef,
    resolveDataUrls: boardPictures.resolveDataUrls,
    onNotice: showSaveNotice,
  });

  const setCamera = useCallback(
    (next: Camera) => actorRef.send({ type: 'SET_CAMERA', camera: next }),
    [actorRef],
  );

  const search = useCanvasSearch({
    shapes: shownShapes,
    camera,
    viewport: { width, height },
    onCameraChange: setCamera,
  });

  // Where the board stands now, for coming back from the slides once full
  // screen has gone and the board has its own size again.
  const boardSizeRef = useRef({ width, height });
  boardSizeRef.current = { width, height };
  const slidesCoverRef = useRef(slidesCover);
  slidesCoverRef.current = slidesCover;
  const slidesOpenRef = useRef(slidesOpen);
  slidesOpenRef.current = slidesOpen;

  // Presenting together. Someone else on the board presenting is offered to
  // join; joined, this screen follows their slides until they stop or it
  // leaves. Turned down, the offer folds to a Join button for as long as
  // they go on.
  const presenter = usePresenter(local ? null : channel);
  const [watchingSince, setWatchingSince] = useState<number | null>(null);
  const [declinedSince, setDeclinedSince] = useState<number | null>(null);
  const watched =
    watchingSince !== null && presenter?.startedAt === watchingSince ? presenter : null;
  const presenterName = presenter?.name.trim() || t('present.someoneElse');
  // Kept past the moment they stop presenting, to say who it was that ended.
  const watchedName = useRef(presenterName);
  if (watched) watchedName.current = presenterName;
  const presentStartedAt = useRef(0);
  // The presenter view: next, the notes and the time, down the right-hand
  // side beside the slide, which moves over to make room. The presenter's
  // own, so not while watching someone else's, and not on a phone.
  const [presenterViewOn, setPresenterViewOn] = useState(false);
  const viewShown = presenterViewOn && presenting && watchingSince === null && !phone;
  const viewWidth = presenterViewWidth(width);
  // How the board's slides are presented, for everyone: kept in the board,
  // and changed by whoever may edit it, which presenting doesn't take away.
  const canChangePresentSettings = !accessRevoked && !(user?.readOnly ?? true);
  const { store: presentSettingsStore, settings: presentSettings } = usePresentSettings(
    doc.yDoc,
    () => canChangePresentSettings,
  );
  const setPresentSetting = useCallback(
    (key: PresentSetting, value: boolean) => presentSettingsStore.set(key, value),
    [presentSettingsStore],
  );
  // The deck as a file, from the same menu: every slide as the board shows it
  // now, with all its steps in. "Preparing" shows only if it takes long
  // enough to notice.
  const downloadingSlides = useRef(false);
  const downloadSlides = useCallback(
    async (format: SlidesDownload) => {
      if (downloadingSlides.current || slides.length === 0) return;
      downloadingSlides.current = true;
      const slow = window.setTimeout(() => showToast(t('present.download.preparing')), 400);
      try {
        const dark = resolvedTheme === 'dark';
        const options = {
          shapes: shownShapes,
          images: boardPictures.cache,
          dark,
          background: canvasBackgroundFor(dark ? 'dark' : 'light'),
        };
        const file =
          format === 'pdf'
            ? await slidesToPdf(slides, options, boardTitle)
            : await slidesToPptx(slides, options, boardTitle);
        downloadFile(toFileName(boardTitle, `.${format}`), file, file.type);
      } catch {
        showToast(t('present.download.failed'));
      } finally {
        window.clearTimeout(slow);
        downloadingSlides.current = false;
      }
    },
    [slides, shownShapes, boardPictures.cache, resolvedTheme, boardTitle, showToast, t],
  );

  const presentation = usePresentation({
    on: presenting,
    follow: watched ? { slideId: watched.slideId, step: watched.step } : null,
    setOn: setPresenting,
    slides,
    shapes: shownShapes,
    board: { width: viewShown ? width - viewWidth : width, height },
    getCamera: () => actorRef.getSnapshot().context.camera,
    setCamera,
    laser,
    reduceMotion:
      reduceMotion || (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false),
    animate: presentSettings.animate,
    onStart: () => {
      presentStartedAt.current = Date.now();
      setPresenterViewOn(false);
      // The board to itself: nothing open, nothing selected, nobody followed.
      if (flowOn) exitFlow();
      search.closeSearch();
      setDiagramsOpen(false);
      follow.stop();
      actorRef.send({ type: 'DESELECT' });
    },
    onEnd: (last) => {
      // Left someone else's: the offer folds to its Join button.
      if (watchingSince !== null) {
        setDeclinedSince(watchingSince);
        setWatchingSince(null);
      }
      if (!last) return;
      // Back to editing on the slide that was showing, beside the panel if
      // it is open.
      setPickedSlideId(last.id);
      glideCamera(
        slideCamera(
          frameBounds(last),
          boardSizeRef.current,
          slidesOpenRef.current ? slidesCoverRef.current : NO_INSET,
        ),
      );
    },
  });
  const startPresentation = useCallback(() => presentation.start(0), [presentation]);

  const togglePresenterView = useCallback(() => setPresenterViewOn((on) => !on), []);

  const joinPresentation = useCallback(() => {
    if (!presenter) return;
    const at = slides.findIndex((slide) => slide.id === presenter.slideId);
    setWatchingSince(presenter.startedAt);
    presentation.start(Math.max(0, at));
  }, [presenter, slides, presentation]);

  // Presenting from here: the slide on screen and the steps in, for everyone
  // else on the board. Watching someone else's sends nothing.
  const presentedSlideId = presentation.slide?.id ?? null;
  useEffect(() => {
    publishPresenting(
      presenting && watchingSince === null && presentedSlideId
        ? {
            slideId: presentedSlideId,
            step: presentation.revealed,
            startedAt: presentStartedAt.current,
          }
        : null,
    );
  }, [publishPresenting, presenting, watchingSince, presentedSlideId, presentation.revealed]);

  // Following someone else's: which one, so its presenter sees who is watching.
  useEffect(() => {
    publishWatching(presenting && watchingSince !== null ? watchingSince : null);
  }, [publishWatching, presenting, watchingSince]);

  // Who is following the presentation given from here, for the invite popup.
  // A phone as the remote: the secret its code carries, made for this page,
  // and the checked presses of the phone that scanned it turning the pages.
  const [remoteToken] = useState(newRemoteToken);
  const remoteControl = useRemoteControl({
    channel: local ? null : channel,
    token: remoteToken,
    enabled: presenting && watchingSince === null,
    onCommand: (command) => (command === 'next' ? presentation.next() : presentation.previous()),
  });

  // Opened on the phone from that code: the remote in front of the board,
  // each press signed with the secret and sent, starting with a hello.
  const [phoneRemoteToken, setPhoneRemoteToken] = useState(() =>
    local ? null : readRemoteToken(window.location.href),
  );
  const remotePressAt = useRef(0);
  const sendRemote = useCallback(
    (command: RemoteCommand | null) => {
      if (!phoneRemoteToken || !canSignRemote()) return;
      // Always later than the press before, whatever the clock does.
      const at = Math.max(Date.now(), remotePressAt.current + 1);
      remotePressAt.current = at;
      void signRemote(phoneRemoteToken, at, command).then(publishRemote);
    },
    [phoneRemoteToken, publishRemote],
  );
  useEffect(() => {
    if (phoneRemoteToken) sendRemote(null);
  }, [phoneRemoteToken, sendRemote]);
  const closeRemote = useCallback(() => {
    setPhoneRemoteToken(null);
    publishRemote(null);
    const here = new URL(window.location.href);
    here.searchParams.delete('remote');
    window.history.replaceState(window.history.state, '', here.href);
  }, [publishRemote]);

  const followers = useFollowers(
    local ? null : channel,
    presenting && watchingSince === null ? presentStartedAt.current : null,
  );

  // Opened from a presentation link: joined as soon as someone presents,
  // without the offer, and the link comes off the address. Nobody presenting
  // yet once the board is here, it says it will join when they start.
  const [arrivalPresent, setArrivalPresent] = useState(
    () => !local && isPresentationLink(window.location.href),
  );
  useEffect(() => {
    if (!arrivalPresent || !presenter || presenting) return;
    setArrivalPresent(false);
    window.history.replaceState(
      window.history.state,
      '',
      withoutPresentationLink(window.location.href),
    );
    joinPresentation();
  }, [arrivalPresent, presenter, presenting, joinPresentation]);
  const toldToWait = useRef(false);
  useEffect(() => {
    if (!arrivalPresent || presenter || !boardSynced || toldToWait.current) return;
    const timer = window.setTimeout(() => {
      toldToWait.current = true;
      showToast(t('present.invite.waiting'));
    }, 2500);
    return () => window.clearTimeout(timer);
  }, [arrivalPresent, presenter, boardSynced, showToast, t]);

  // The presentation being watched has stopped, or its presenter has gone:
  // this screen goes back to the board, and says why.
  const { end: endPresentation } = presentation;
  useEffect(() => {
    if (watchingSince === null || !presenting || watched) return;
    setWatchingSince(null);
    endPresentation();
    showToast(t('present.ended', { name: watchedName.current }));
  }, [watchingSince, presenting, watched, endPresentation, showToast, t]);
  // From the slide being put together, to see its steps as they will play.
  const previewSlide = useCallback(() => {
    const at = slides.findIndex((slide) => slide.id === activeSlideId);
    presentation.start(Math.max(0, at));
  }, [presentation, slides, activeSlideId]);

  const handleUndo = useCallback(() => {
    const undoing = doc.peekUndoItem();
    doc.undo();
    const moved = viewEditRef.current;
    if (moved && undoing && undoing === moved.undoItem) {
      actorRef.send({ type: 'SET_CAMERA', camera: moved.before });
      // The redo of this undo is a fresh stack item; remember it so redoing
      // the edit takes the viewport forward again.
      moved.undoItem = null;
      moved.redoItem = doc.peekRedoItem();
    }
  }, [actorRef, doc]);

  const handleRedo = useCallback(() => {
    const redoing = doc.peekRedoItem();
    doc.redo();
    const moved = viewEditRef.current;
    if (moved && redoing && redoing === moved.redoItem) {
      actorRef.send({ type: 'SET_CAMERA', camera: moved.after });
      moved.redoItem = null;
      moved.undoItem = doc.peekUndoItem();
    }
  }, [actorRef, doc]);

  /**
   * Fingers moving the board. Pan and zoom go through the wheel's own camera
   * moves, which also end a follow. The view from before is kept, so a hand
   * that turns out to have been settling in to write can be put back.
   */
  /** The camera this instant, ahead of the render that will show it. */
  const getLiveCamera = useCallback(() => actorRef.getSnapshot().context.camera, [actorRef]);
  const touchCameraRef = useRef<Camera | null>(null);
  const touchNavigation = useMemo<TouchNavigation>(
    () => ({
      begin: () => {
        touchCameraRef.current = actorRef.getSnapshot().context.camera;
      },
      pan: handleWheelPan,
      zoom: (factor, anchor) => handleWheelZoom(factor, anchor, false),
      end: () => {
        touchCameraRef.current = null;
      },
      cancel: () => {
        const before = touchCameraRef.current;
        touchCameraRef.current = null;
        if (before) actorRef.send({ type: 'SET_CAMERA', camera: before });
      },
      undo: handleUndo,
      redo: handleRedo,
    }),
    [actorRef, handleWheelPan, handleWheelZoom, handleUndo, handleRedo],
  );

  /**
   * Empty the board and put the view back where a new one starts.
   *
   * One `replaceShapes` transaction, so it lands as a single undo step that
   * also replicates: everyone in the room sees the board clear at once, and
   * whoever did it is one ⌘Z from putting it back. The undo group is broken on
   * both sides so the reset is its own step — the undo manager coalesces edits
   * within a second of each other, which is easily fast enough to swallow a
   * stroke drawn just before the reset, or one drawn just after it.
   *
   * The image cache is deliberately left alone. Board images are held by the
   * server and addressed by content, so dropping the decoded bitmaps would
   * only force a refetch of the very images an undo is about to ask for again.
   */
  const handleResetCanvas = useCallback(() => {
    // Read through the actor rather than the render-time value, so this is the
    // camera as it stands at the moment of the reset.
    const before = actorRef.getSnapshot().context.camera;

    const topBefore = doc.peekUndoItem();
    doc.breakUndoGroup();
    doc.replaceShapes([]);
    doc.breakUndoGroup();
    const topAfter = doc.peekUndoItem();

    // Escape rather than merely deselecting: it also abandons a half-drawn
    // shape and closes the text editor, either of which would otherwise be
    // left pointing at a shape the reset has just removed.
    actorRef.send({ type: 'ESCAPE' });
    setRenamingFrameId(null);
    actorRef.send({ type: 'SET_CAMERA', camera: IDENTITY_CAMERA });

    // An empty board has nothing to clear, so the transaction is empty and no
    // undo step is created — `peekUndoItem` would hand back whatever edit was
    // already on top. Pairing the camera with that one would drag the viewport
    // back here the next time an unrelated edit was undone, so the pairing is
    // only recorded when this reset genuinely made a step of its own. The
    // recentre is then simply not undoable, which is honest: nothing was lost.
    if (topAfter !== topBefore) {
      viewEditRef.current = {
        undoItem: topAfter,
        redoItem: null,
        before,
        after: IDENTITY_CAMERA,
      };
    }
  }, [actorRef, doc]);

  // What the two questions say, held while they sink away on close: confirming
  // a reset empties the board, which would otherwise rewrite the question as
  // it leaves.
  const resetShapeCount = useRef(shapes.length);
  if (resetOpen) resetShapeCount.current = shapes.length;
  const lastReplace = useRef(pendingReplace);
  if (pendingReplace) lastReplace.current = pendingReplace;
  const replaceShapeCount = useRef(shapes.length);
  if (pendingReplace) replaceShapeCount.current = shapes.length;

  const confirmReset = useCallback(() => {
    const hadShapes = resetShapeCount.current > 0;
    setResetOpen(false);
    handleResetCanvas();
    // A phone has no keyboard to undo with, so the way back is offered here.
    if (phone && hadShapes) {
      showPhoneBanner(translate('ps.banner.canvasCleared'), {
        label: translate('ps.banner.undo'),
        run: handleUndo,
      });
    }
  }, [handleResetCanvas, phone, showPhoneBanner, handleUndo]);

  /**
   * Copy this board's own URL.
   *
   * Distinct from the share dialog: this is the link for people who can
   * already reach the board, and it mints nothing. Opening it signs the
   * recipient in against their own access — see useAuthToken, which now
   * recovers a token when a board is opened without one. Someone with no
   * access needs a share link instead.
   */
  const handleCopyBoardLink = useCallback(async () => {
    if (!runsSharing) return;
    const url = window.location.href;
    try {
      await navigator.clipboard.writeText(url);
      // On a phone, a banner with the way on to sharing it live.
      if (phone) {
        showPhoneBanner(translate('ps.banner.linkCopied'), {
          label: translate('ps.banner.liveCollaboration'),
          run: showShare,
        });
        return;
      }
      setNotice({
        title: translate('notices.linkCopied'),
        body: translate('notices.linkCopiedBody'),
        link: { url, copied: true },
      });
    } catch {
      setNotice({
        title: translate('notices.linkCopyFailed'),
        body: translate('notices.linkCopyFailedAddressBar'),
        link: { url, copied: false },
      });
    }
  }, [runsSharing, phone, showPhoneBanner, showShare]);

  /**
   * Copy a link that opens this board with the selection in view, for anyone
   * who can already open the board. Said with a toast, which asks nothing and
   * goes by itself. A copy that failed still gets the notice, which shows the
   * link so it can be copied by hand.
   */
  const handleCopyLinkToSelection = useCallback(async () => {
    if (!runsSharing) return;
    const selected = shapes.filter((shape) => selectedIds.includes(shape.id));
    if (selected.length === 0) return;
    const url = shapeLinkFor(window.location.href, selected);
    try {
      await navigator.clipboard.writeText(url);
      showToast(translate('notices.linkCopiedToClipboard'));
    } catch {
      setNotice({
        title: translate('notices.linkCopyFailed'),
        body: translate('notices.linkCopyFailedBelow'),
        link: { url, copied: false },
      });
    }
  }, [shapes, selectedIds, showToast, runsSharing]);

  // --- copy as --------------------------------------------------------------
  // Each copies the selection, or the board when nothing is selected: the
  // shapes showing on it, as an export takes them. Nothing here changes the
  // board, so a viewer may copy too.
  const copyData = useMemo(
    () => copyDataFor(shownShapes, selectedShapes),
    [shownShapes, selectedShapes],
  );
  const canCopyAs = copyData.length > 0;
  const canCopyAsPng = canCopyAs && canWriteClipboardItems();
  const canCopyAsText = useMemo(() => hasWords(copyData), [copyData]);
  const canCopyAsMermaid = useMemo(
    () => hasMindMap(copyData) || hasFlowchart(copyData),
    [copyData],
  );

  // A link card and an embed of the same page, each made into the other. One
  // shape, unlocked; and a card only for a page a site lets the board show.
  const convertible =
    !readOnly && selectedShapes.length === 1 && editableIds.length === 1
      ? selectedShapes[0]!
      : null;
  const canConvertToEmbed =
    convertible !== null && isBookmark(convertible) && resolveEmbed(convertible.url) !== null;
  const canConvertToLinkCard =
    convertible !== null && isEmbed(convertible) && resolveEmbed(convertible.url) !== null;
  const handleConvertToEmbed = useCallback(() => {
    if (!convertible || !isBookmark(convertible)) return;
    const embed = resolveEmbed(convertible.url);
    if (!embed) return;
    // Kept in the card's box: the card was sized where it stands.
    replaceShape(
      convertible,
      createEmbed({
        id: genId(),
        x: convertible.x,
        y: convertible.y,
        width: convertible.width,
        height: convertible.height,
        url: embed.url,
        // What the card already knows about the page is the embed's still.
        title: convertible.title,
        poster: readPreviewImageName(convertible.image),
      }),
    );
  }, [convertible, replaceShape]);
  const handleConvertToLinkCard = useCallback(() => {
    if (!convertible || !isEmbed(convertible)) return;
    const url = readBookmarkUrl(convertible.url);
    if (!url) return;
    replaceShape(
      convertible,
      createBookmark({
        id: genId(),
        x: convertible.x,
        y: convertible.y,
        width: Math.max(MIN_BOOKMARK_WIDTH, convertible.width),
        height: Math.max(MIN_BOOKMARK_HEIGHT, convertible.height),
        url,
      }),
    );
  }, [convertible, replaceShape]);

  /** Said once the clipboard has it: "Copied selection as PNG". */
  const showCopied = useCallback(
    (format: string) => {
      track('copied_as', { format });
      const shown = format === 'text' ? translate('copy.formatText') : format;
      const subject = copySubjectFor(selectedShapes);
      showToast(
        translate(
          subject === 'board'
            ? 'copy.copiedBoard'
            : subject === 'frame'
              ? 'copy.copiedFrame'
              : 'copy.copiedSelection',
          { format: shown },
        ),
      );
    },
    [selectedShapes, showToast],
  );
  const showCopyFailed = useCallback(
    (err: unknown) => {
      // The clipboard's own refusals are DOMExceptions worded for developers;
      // ours are worded for the person copying.
      const ours = err instanceof Error && !(err instanceof DOMException);
      showToast(
        err instanceof ExportTooLargeError
          ? translate('copy.tooLarge')
          : ours
            ? err.message
            : translate('copy.failed'),
        'warn',
      );
    },
    [showToast],
  );

  /**
   * An image as the screen shows it: the theme on screen and its background.
   * Export image is where to choose otherwise.
   */
  const copyImageSettings = useCallback(
    (scale: number, region: ExportScope['region']): ImageExportSettings => ({
      scale,
      withBackground: true,
      dark: presenceTheme === 'dark',
      embedScene: false,
      backgroundColor: canvasBackgroundFor(presenceTheme),
      region,
    }),
    [presenceTheme],
  );

  /**
   * At twice the size, so it pastes sharp on a sharp screen — or once, where
   * twice is more than a canvas holds. Handed to the clipboard before the PNG
   * is encoded: Safari refuses a write that waits for it.
   */
  const handleCopyAsPng = useCallback(() => {
    const { shapes: drawn, region } = exportScopeFor(shownShapes, selectedShapes);
    if (drawn.length === 0 && !region) return;
    const render = (scale: number) =>
      renderExportCanvas(drawn, copyImageSettings(scale, region), boardPictures.cache).canvas;

    let canvas: HTMLCanvasElement;
    try {
      try {
        canvas = render(2);
      } catch (err) {
        if (!(err instanceof ExportTooLargeError)) throw err;
        canvas = render(1);
      }
    } catch (err) {
      showCopyFailed(err);
      return;
    }
    copyPngToClipboard(canvasToPngBlob(canvas)).then(() => showCopied('PNG'), showCopyFailed);
  }, [shownShapes, selectedShapes, copyImageSettings, boardPictures, showCopied, showCopyFailed]);

  /** The SVG element alone. Images go in as their stored bytes, so a vector stays one. */
  const handleCopyAsSvg = useCallback(() => {
    const { shapes: drawn, region } = exportScopeFor(shownShapes, selectedShapes);
    if (drawn.length === 0 && !region) return;
    const svg = boardPictures
      .resolveDataUrls(drawn)
      .then((dataUrls) => svgMarkup(drawn, copyImageSettings(1, region), dataUrls));
    writeLateTextToClipboard(svg).then(() => showCopied('SVG'), showCopyFailed);
  }, [shownShapes, selectedShapes, boardPictures, copyImageSettings, showCopied, showCopyFailed]);

  const copyAsPlainText = useCallback(
    (text: string, format: string) => {
      const written =
        navigator.clipboard?.writeText(text) ??
        Promise.reject(new Error(translate('copy.noClipboard')));
      written.then(() => showCopied(format), showCopyFailed);
    },
    [showCopied, showCopyFailed],
  );

  const handleCopyAsText = useCallback(() => {
    if (canCopyAsText) copyAsPlainText(copyTextOf(copyData), 'text');
  }, [canCopyAsText, copyData, copyAsPlainText]);

  const handleCopyAsMermaid = useCallback(() => {
    // A mind map copies as Mermaid's own mind map; anything else as a
    // flowchart, which is all the rest of the board can be.
    const chart = hasMindMap(copyData)
      ? mindMapMermaid(copyData.filter(isTopic))
      : mermaidFlowchart(copyData);
    if (chart !== null) copyAsPlainText(chart, 'Mermaid');
  }, [copyData, copyAsPlainText]);

  const handleCopyAsJson = useCallback(() => {
    if (canCopyAs) copyAsPlainText(copyJsonOf(copyData), 'JSON');
  }, [canCopyAs, copyData, copyAsPlainText]);

  // --- words in shapes ------------------------------------------------------
  // What the three Edit rows would act on: only what can be changed.
  const editableSelection = useMemo(() => {
    const editable = new Set(editableIds);
    return selectedShapes.filter((shape) => editable.has(shape.id));
  }, [selectedShapes, editableIds]);
  const bindPair = useMemo(
    () =>
      editableSelection.length === selectedShapes.length ? bindablePair(editableSelection) : null,
    [editableSelection, selectedShapes.length],
  );
  const unbindable = useMemo(() => unbindableShapes(editableSelection), [editableSelection]);
  const wrappable = useMemo(() => wrappableTexts(editableSelection), [editableSelection]);
  const canBindText = !readOnly && bindPair !== null;
  const canUnbindText = !readOnly && unbindable.length > 0;
  const canWrapText = !readOnly && wrappable.length > 0;

  /** Bind text to container: the text becomes the shape's words. One undo step. */
  const handleBindText = useCallback(() => {
    if (!bindPair) return;
    const { container, removeId } = bindTextToShape(bindPair.text, bindPair.container);
    doc.batch(() => {
      doc.updateShape(container.id, {
        label: container.label,
        fontSize: container.fontSize,
        fontFamily: container.fontFamily,
        textAlign: container.textAlign,
        x: container.x,
        y: container.y,
        width: container.width,
        height: container.height,
      });
      doc.deleteShapes([removeId]);
    });
    actorRef.send({ type: 'SELECT_ALL', shapeIds: [container.id] });
  }, [bindPair, doc, actorRef]);

  /** Unbind text: each shape's words come out as a text shape, selected. One undo step. */
  const handleUnbindText = useCallback(() => {
    const made: string[] = [];
    doc.batch(() => {
      for (const container of unbindable) {
        const result = unbindTextFromShape(container, genId());
        if (!result) continue;
        doc.updateShape(container.id, result.containerPatch);
        doc.addShape(result.text);
        made.push(result.text.id);
      }
    });
    if (made.length > 0) actorRef.send({ type: 'SELECT_ALL', shapeIds: made });
  }, [unbindable, doc, actorRef]);

  /** Wrap text in container: a box round each text, holding it. One undo step. */
  const handleWrapText = useCallback(() => {
    const made: string[] = [];
    doc.batch(() => {
      for (const text of wrappable) {
        const result = wrapTextInShape(text, genId(), itemStyle, doc.getShapes());
        doc.addShape(result.container);
        for (const arrow of result.arrows) doc.updateShape(arrow.id, arrow.patch);
        doc.deleteShapes([result.removeId]);
        made.push(result.container.id);
      }
    });
    if (made.length > 0) actorRef.send({ type: 'SELECT_ALL', shapeIds: made });
  }, [wrappable, doc, itemStyle, actorRef]);

  /**
   * Keep the selection in the account's library, named after what it says.
   * Said with a toast either way: what went in, what had to stay out, or why
   * none of it did.
   */
  const { enabled: libraryEnabled, add: addToLibrary, markUsed: markLibraryUsed } = library;
  const handleAddToLibrary = useCallback(async () => {
    if (!libraryEnabled || selectedIds.length === 0) return;
    const { shapes: kept, imagesLeftOut } = libraryShapesFor(selectedIds, shapes);
    if (kept.length === 0) {
      showToast(
        imagesLeftOut > 0 ? translate('libraryAdd.noImages') : translate('libraryAdd.nothing'),
        'warn',
      );
      return;
    }
    try {
      await addToLibrary(kept, libraryItemName(kept));
      track('library_item_added');
      showToast(
        imagesLeftOut === 0
          ? translate('libraryAdd.added')
          : translate('libraryAdd.addedWithout', { count: imagesLeftOut }),
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : translate('library.addFailed'), 'warn');
    }
  }, [libraryEnabled, addToLibrary, selectedIds, shapes, showToast]);

  /**
   * Put library items on the board: in the middle of the view, or where it
   * was dropped. Several stand side by side in the order given. One undo step,
   * and selected, as a paste is — the frames and loose shapes, which bring
   * what stands in the frames along.
   */
  const placeLibraryItems = useCallback(
    (entries: readonly LibraryEntry[], at?: Point) => {
      if (readOnly || entries.length === 0) return [];
      const row: Shape[] = [];
      let left = 0;
      for (const entry of entries) {
        const copies = signedCopies(withFreshIds(entry.shapes, genId), noteAuthorRef.current);
        const bounds = computeBoundingRect(copies);
        if (!bounds) continue;
        // Each item's middle on one line, LIBRARY_ROW_GAP after the last.
        const dx = left - bounds.x;
        const dy = -(bounds.y + bounds.height / 2);
        for (const shape of copies) row.push({ ...shape, x: shape.x + dx, y: shape.y + dy });
        left += bounds.width + LIBRARY_ROW_GAP;
      }
      const placed = shapesCentredOn(row, at ?? viewportCentre(), doc.getShapes());
      if (placed.length === 0) return [];
      doc.batch(() => {
        for (const shape of placed) doc.addShape(shape);
      });
      const ids = new Set(placed.map((shape) => shape.id));
      actorRef.send({
        type: 'SELECT_ALL',
        shapeIds: placed
          .filter((shape) => shape.frameId == null || !ids.has(shape.frameId))
          .map((shape) => shape.id),
      });
      // Oldest first, so the first picked ends up first in Recently used.
      for (const entry of [...entries].reverse()) markLibraryUsed(entry.id);
      track('library_item_placed');
      return placed;
    },
    [readOnly, viewportCentre, doc, actorRef, markLibraryUsed],
  );
  const placeLibraryItem = useCallback(
    (entry: LibraryEntry, at?: Point) => {
      placeLibraryItems([entry], at);
    },
    [placeLibraryItems],
  );

  /** The phone's library places, then offers the way back: there is no keyboard to undo with. */
  const placeFromPhoneLibrary = useCallback(
    (entries: readonly LibraryEntry[]) => {
      const placed = placeLibraryItems(entries);
      // Several side by side can run past a phone's narrow view: the board
      // draws back until they all show.
      const bounds = computeBoundingRect(placed);
      if (
        bounds &&
        (bounds.width * camera.zoom > width * 0.9 || bounds.height * camera.zoom > height * 0.7)
      ) {
        const framed = cameraFraming(placed);
        if (framed) glideCamera(framed);
      }
      showPhoneBanner(
        entries.length === 1
          ? translate('ps.lib.placed', { name: entries[0]!.name })
          : translate('ps.lib.placedMany', { count: entries.length }),
        { label: translate('ps.banner.undo'), run: handleUndo },
      );
    },
    [
      placeLibraryItems,
      camera.zoom,
      width,
      height,
      cameraFraming,
      glideCamera,
      showPhoneBanner,
      handleUndo,
    ],
  );

  /**
   * Put a generated diagram on the board: laid out afresh from its lines, so
   * every insert gets its own shapes, centred in the view, selected, and one
   * undo step — the same as placing a library item. The panel closes so the
   * diagram can be seen, and its icons upload as pictures pasted in do.
   */
  const { adoptImages, cache: imageCache } = images;
  // A generated diagram is drawn the way the style panel would draw a shape
  // now, so it matches what the person draws by hand beside it.
  const diagramStyle = useMemo<DiagramStyle>(
    () => ({
      strokeWidth: itemStyle.strokeWidth,
      strokeStyle: itemStyle.strokeStyle,
      roughness: itemStyle.roughness,
      edges: itemStyle.edges,
      fillStyle: itemStyle.fillStyle,
      filled: itemStyle.fillColor !== null,
      fontFamily: itemStyle.fontFamily,
      fontSize: itemStyle.fontSize,
      arrowhead: itemStyle.endArrowhead,
    }),
    [itemStyle],
  );
  const markDiagramInserted = diagrams.markInserted;

  /** Selects shapes a diagram placed, and fits them in view when they are bigger than it. */
  const selectPlacedDiagram = useCallback(
    (placed: readonly Shape[]) => {
      actorRef.send({ type: 'SELECT_ALL', shapeIds: placed.map((shape) => shape.id) });
      const rect = computeBoundingRect(placed);
      if (
        rect &&
        (rect.width * camera.zoom > width * 0.9 || rect.height * camera.zoom > height * 0.85)
      ) {
        actorRef.send({
          type: 'SET_CAMERA',
          camera: fitRectToViewport(rect, { width, height }),
        });
      }
    },
    [actorRef, camera, width, height],
  );

  /** How a mind map from the AI panel is drawn: in the layout, lines and outline the panel shows. */
  const mindMapLook = useCallback(() => {
    const { mapLayout, mapLines, topicShape } = actorRef.getSnapshot().context.itemStyle;
    return { mapLayout, mapLines, topicShape };
  }, [actorRef]);

  const insertDiagram = useCallback(
    async (entry: DiagramEntry) => {
      if (readOnly) return;
      const { shapes, icons, pictures } = await composeDiagram(entry.lines, genId, {
        style: diagramStyle,
        scale: newShapeScale(camera, preferences.values.dynamicSize),
        mindMap: mindMapLook(),
      });
      const centre = {
        x: camera.x + width / 2 / camera.zoom,
        y: camera.y + height / 2 / camera.zoom,
      };
      const placed = shapesCentredOn(shapes, centre, doc.getShapes());
      if (placed.length === 0) return;
      // The icons are already drawn, so they paint at once rather than being
      // asked of storage before their upload has landed.
      for (const [fileId, picture] of pictures) imageCache.put(fileId, picture);
      doc.batch(() => {
        for (const shape of placed) doc.addShape(shape);
      });
      void adoptImages(icons);
      markDiagramInserted(
        entry.id,
        placed.map((shape) => shape.id),
      );
      setDiagramsOpen(false);
      setDiagramsMinimized(false);
      selectPlacedDiagram(placed);
      track('diagram_inserted', { change: Boolean(entry.changeOf) });
    },
    [
      mindMapLook,
      readOnly,
      width,
      height,
      camera,
      doc,
      adoptImages,
      imageCache,
      diagramStyle,
      preferences.values.dynamicSize,
      markDiagramInserted,
      selectPlacedDiagram,
    ],
  );

  /**
   * One version on the board swapped for another, where the first stands:
   * its shapes go, the new ones are centred on the same spot, and one undo
   * brings the old one back. Locked shapes stay, as they do from a delete.
   */
  const replaceDiagram = useCallback(
    async (entry: DiagramEntry, previous: DiagramEntry) => {
      if (readOnly) return;
      const current = doc.getShapes();
      const locked = lockedShapeIds(current);
      const old = new Set(previous.inserted ?? []);
      const leaving = current.filter((shape) => old.has(shape.id) && !locked.has(shape.id));
      const rect = computeBoundingRect(leaving);
      if (!rect) {
        void insertDiagram(entry);
        return;
      }
      const { shapes, icons, pictures } = await composeDiagram(entry.lines, genId, {
        style: diagramStyle,
        scale: newShapeScale(camera, preferences.values.dynamicSize),
        mindMap: mindMapLook(),
      });
      const going = leaving.map((shape) => shape.id);
      const goingSet = new Set(going);
      const placed = shapesCentredOn(
        shapes,
        { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 },
        doc.getShapes().filter((shape) => !goingSet.has(shape.id)),
      );
      if (placed.length === 0) return;
      for (const [fileId, picture] of pictures) imageCache.put(fileId, picture);
      const shapesById = new Map(current.map((shape) => [shape.id, shape]));
      comments.store.holdPins(goingSet, (thread) => anchorPoint(thread.anchor, shapesById));
      doc.batch(() => {
        releaseArrowsFrom(doc, going);
        doc.deleteShapes(going);
        for (const shape of placed) doc.addShape(shape);
      });
      void adoptImages(icons);
      markDiagramInserted(
        entry.id,
        placed.map((shape) => shape.id),
      );
      setDiagramsOpen(false);
      setDiagramsMinimized(false);
      selectPlacedDiagram(placed);
      track('diagram_inserted', { change: true });
    },
    [
      mindMapLook,
      readOnly,
      doc,
      camera,
      diagramStyle,
      preferences.values.dynamicSize,
      imageCache,
      comments.store,
      adoptImages,
      markDiagramInserted,
      insertDiagram,
      selectPlacedDiagram,
    ],
  );

  /** The shapes a diagram placed, selected and in view, with the panel put away. */
  const showDiagramOnBoard = useCallback(
    (entry: DiagramEntry) => {
      const ids = new Set(entry.inserted ?? []);
      const there = doc.getShapes().filter((shape) => ids.has(shape.id));
      if (there.length === 0) return;
      setDiagramsMinimized(true);
      selectPlacedDiagram(there);
    },
    [doc, selectPlacedDiagram],
  );

  // Whichever library it came from, the panel holds the item being dragged.
  const handleDropLibraryItem = useCallback(
    (id: string, at: Point) => {
      const entry = draggedLibraryEntry(id);
      if (entry) placeLibraryItem(entry, at);
    },
    [placeLibraryItem],
  );

  /**
   * A link to a place on this board, followed without leaving: the view moves
   * there, as it does when the board is opened at one. Answers whether it took
   * the link — anything else is left to the browser to open.
   */
  const handleFollowLink = useCallback(
    (link: string) => {
      if (!isLinkToThisBoard(link, window.location.href)) return false;
      const target = readShapeLink(link);
      if (!target) return false;
      const rect = shapeLinkRect(target, shownShapes);
      if (rect) {
        actorRef.send({
          type: 'SET_CAMERA',
          camera: fitRectToViewport(rect, { width, height }, { maxZoom: 1 }),
        });
      } else {
        setNotice(shapesNotFound());
      }
      return true;
    },
    [actorRef, shownShapes, width, height],
  );

  // The notice's way to invite someone new: it gives way to the Share window.
  const shareFromNotice = useCallback(() => {
    setNotice(null);
    setShareOpen(true);
  }, []);

  const selectionHasTopic = useMemo(
    () => shapes.some((shape) => isTopic(shape) && selectedIds.includes(shape.id)),
    [shapes, selectedIds],
  );
  // Whoever runs the board's sharing hides likes from everyone and shows them
  // again: from the board's menu, or from a note's.
  const canHideLikes =
    runsSharing &&
    !local &&
    (contextMenuTarget === 'canvas' ||
      shapes.some((shape) => isNote(shape) && selectedIds.includes(shape.id)));
  const { store: likeStore, likes } = noteLikes;
  const toggleLikesHidden = useCallback(() => {
    const hiding = !likes.hidden;
    if (likeStore.setHidden(hiding)) {
      showToast(t(hiding ? 'notes.likesHiddenToast' : 'notes.likesShownToast'));
    }
  }, [likeStore, likes.hidden, showToast, t]);
  const toggleNoteLike = useCallback(
    (noteId: string) => {
      if (user) likeStore.toggle(noteId, { id: user.id, name: user.name });
    },
    [likeStore, user],
  );
  // The notes the hearts sit on: drawn as the canvas draws them, grown by
  // whatever is being typed, less the one open for typing here.
  const likeableNotes = useMemo(
    () =>
      visibleShapes(shapesForRender).filter(
        (shape): shape is NoteShape => isNote(shape) && shape.id !== editingTextShapeId,
      ),
    [shapesForRender, editingTextShapeId],
  );
  /**
   * Pick out every topic further out along the selected ones, as well as them
   * — what restyling a branch wants. Folded topics stay out, as they are out
   * of sight, and so do locked ones, as they could not be changed anyway.
   */
  const handleSelectBranch = useCallback(() => {
    const branch = new Set(withMindMapBranches(selectedIds, shapes));
    const picked = pickableShapes.filter((shape) => branch.has(shape.id)).map((shape) => shape.id);
    actorRef.send({ type: 'SELECT_ALL', shapeIds: picked });
  }, [actorRef, selectedIds, shapes, pickableShapes]);

  const pickedTableId = pickedCell ? cells.table?.id : undefined;
  const pickedRow = pickedCell?.row;
  const pickedColumn = pickedCell?.column;
  const clearPickedCell = useCallback(() => {
    if (pickedTableId === undefined || pickedRow === undefined || pickedColumn === undefined)
      return;
    changeTable(pickedTableId, (table) =>
      withCellsFilled(table, pickedRow, pickedColumn, [['']], genId),
    );
  }, [changeTable, pickedTableId, pickedRow, pickedColumn]);
  // With a cell picked out, copy, cut and paste work on that cell.
  const pickedWords =
    cells.table && pickedCell
      ? tableCellText(cells.table, pickedCell.row, pickedCell.column)
      : null;

  const handleCopy = useCallback(async () => {
    if (selectedIds.length === 0) return;
    if (pickedWords !== null) {
      await writeWordsToClipboard(pickedWords);
      return;
    }
    // A topic is copied with its branch, as it is deleted with it.
    const copied = new Set(withMindMapBranches(selectedIds, shapes));
    const selectedShapes = shapes.filter((s) => copied.has(s.id));
    await writeShapesToClipboard(selectedShapes);
  }, [shapes, selectedIds, pickedWords]);

  const handleCut = useCallback(async () => {
    if (selectedIds.length === 0) return;
    if (pickedWords !== null) {
      if (await writeWordsToClipboard(pickedWords)) clearPickedCell();
      return;
    }
    const copied = new Set(withMindMapBranches(selectedIds, shapes));
    const selectedShapes = shapes.filter((s) => copied.has(s.id));
    const wroteOK = await writeShapesToClipboard(selectedShapes);
    // Delete via same event as Delete key — one undo step. Locked shapes are
    // copied and stay; with nothing else picked the cut is only a copy, and
    // the selection is kept rather than let go of for nothing.
    if (wroteOK && editableIds.length > 0) {
      actorRef.send({ type: 'DELETE_SELECTED' });
    }
  }, [shapes, selectedIds, editableIds, actorRef, pickedWords, clearPickedCell]);

  /**
   * Writing off the clipboard as a text shape, in the style new text is typed
   * in and wrapped to what fits the view.
   *
   * Left at the origin: it was copied from no place on the board, so where it
   * goes is for whoever pastes it to say.
   */
  const textShapeFromClipboard = useCallback(
    (text: string): Shape => {
      const { itemStyle, camera, dynamicSize } = actorRef.getSnapshot().context;
      const scale = newShapeScale(camera, dynamicSize);
      const blank = createText({
        id: genId(),
        x: 0,
        y: 0,
        text: '',
        strokeColor: itemStyle.strokeColor,
        opacity: itemStyle.opacity,
        fontFamily: itemStyle.fontFamily,
        fontSize: itemStyle.fontSize,
        textAlign: itemStyle.textAlign,
        scale,
      });
      // Measured as the shape itself will be, font and scale included, so a
      // line that is said to fit is one that is drawn fitting.
      const widthOf = (line: string) => shapeBounds({ ...blank, text: line }).width;
      const widest = pastedTextWidth(width, camera.zoom, scale);

      return { ...blank, text: wrappedToWidth(text, widest, widthOf) };
    },
    [actorRef, width],
  );

  /** Say so when pasted cells ran past the most a table holds. */
  const noteCellsLeftOut = useCallback((row: number, column: number, words: Cells) => {
    const across = column + columnsIn(words);
    if (row + words.length <= MAX_TABLE_ROWS && across <= MAX_TABLE_COLUMNS) return;
    setNotice({
      title: translate('tables.leftOut'),
      body: translate('tables.leftOutBody', { rows: MAX_TABLE_ROWS, columns: MAX_TABLE_COLUMNS }),
    });
  }, []);

  /** Write cells over the table from the one picked out; false when none is. */
  const fillFromPickedCell = useCallback(
    (words: Cells): boolean => {
      if (pickedTableId === undefined || pickedRow === undefined || pickedColumn === undefined) {
        return false;
      }
      changeTable(pickedTableId, (table) =>
        withCellsFilled(table, pickedRow, pickedColumn, words, genId),
      );
      noteCellsLeftOut(pickedRow, pickedColumn, words);
      return true;
    },
    [changeTable, noteCellsLeftOut, pickedTableId, pickedRow, pickedColumn],
  );

  /**
   * Put the clipboard on the board: beside what it was copied from, or — given
   * a point — with the middle of what arrives on that point.
   *
   * `carried` is what a paste keystroke brought with it, used in place of
   * asking for the clipboard. Resolves to whether there was anything to paste.
   */
  const pasteClipboard = useCallback(
    async (at?: Point, carried?: CarriedPaste): Promise<boolean> => {
      const paste = carried ?? (await readClipboard());
      // A spreadsheet puts a picture of its cells beside them, and its cells
      // are what was meant. Any other picture comes first: a screenshot carries
      // no text to find, and looking for text first would drop the paste.
      const carriedTable = carriedCells(paste);
      if (!readOnly && !carriedTable && paste.images.length > 0) {
        handleInsertImages(paste.images, at);
        return true;
      }

      const content = clipboardContentFrom(paste, genId);

      // Into the cell picked out, and on over the ones right of it and below.
      if (!at && !readOnly) {
        const words = carriedTable ?? (content?.kind === 'text' ? [[content.text]] : null);
        if (words && fillFromPickedCell(words)) return true;
      }
      if (!content) return false;

      // An SVG copied as text — from Copy as SVG or anywhere else — is the
      // picture, not its markup.
      if (content.kind === 'svg') {
        if (readOnly) return false;
        handleInsertImages([content.file], at);
        return true;
      }

      // Words pasted with one topic selected grow under it, an indented list
      // as branches of branches — however the list was copied, from wherever.
      if ((content.kind === 'text' || content.kind === 'cells') && !readOnly && !at) {
        const { selectedIds: picked } = actorRef.getSnapshot().context;
        const current = doc.getShapes();
        const parent =
          picked.length === 1 ? current.find((shape) => shape.id === picked[0]) : undefined;
        const outline = parent && isTopic(parent) ? parseOutline(pastedText(paste.text)) : null;
        if (parent && isTopic(parent) && outline && !lockedShapeIds(current).has(parent.id)) {
          const grown = topicsFromOutline(current, parent.id, outline, genId);
          doc.breakUndoGroup();
          doc.batch(() => {
            if (parent.collapsed === true) doc.updateShape(parent.id, { collapsed: false });
            for (const topic of grown) doc.addShape(topic);
          });
          doc.breakUndoGroup();
          actorRef.send({
            type: 'SELECT_ALL',
            shapeIds: grown.filter((topic) => topic.parentId === parent.id).map((t) => t.id),
          });
          return true;
        }
      }

      if (content.kind === 'cells') {
        if (readOnly) return false;
        const { cells: words } = content;
        const across = Math.min(MAX_TABLE_COLUMNS, columnsIn(words));
        insertTable(
          { columns: across, rows: Math.min(MAX_TABLE_ROWS, words.length) },
          { cells: words, at },
        );
        noteCellsLeftOut(0, 0, words);
        return true;
      }

      // A link to a page a site lets the board show is pasted as that page,
      // not as its address written out.
      const embedUrl = content.kind === 'text' && !readOnly ? parseEmbedInput(content.text) : null;
      if (embedUrl) {
        insertEmbed(embedUrl, at);
        return true;
      }
      // Any other web address pasted on its own is a card for its page.
      const cardUrl = content.kind === 'text' && !readOnly ? pastedLinkCardUrl(content.text) : null;
      if (cardUrl) {
        insertLinkCard(cardUrl, at);
        return true;
      }

      let placedShapes: Shape[];
      if (content.kind === 'text') {
        // Text was copied from nowhere on the board, so there is nothing to
        // land beside: without a point it goes in the middle of the view.
        placedShapes = shapesCentredOn(
          [textShapeFromClipboard(content.text)],
          at ?? viewportCentre(),
          doc.getShapes(),
        );
      } else if (at) {
        placedShapes = shapesCentredOn(
          signedCopies(content.shapes, noteAuthorRef.current),
          at,
          doc.getShapes(),
        );
      } else {
        // With nowhere to aim for, offset each pasted shape 20px in both axes
        // so they're visually distinguishable from the originals
        const OFFSET = 20;
        placedShapes = signedCopies(content.shapes, noteAuthorRef.current).map((s) => ({
          ...s,
          x: s.x + OFFSET,
          y: s.y + OFFSET,
        }));
      }

      // Add each shape via the document — each addShape assigns a fresh
      // fractional zIndex above current max, so pasted shapes land on top
      // in their original relative order
      for (const shape of placedShapes) {
        doc.addShape(shape);
      }

      // Auto-select the pasted shapes so user can immediately drag them
      actorRef.send({
        type: 'SELECT_ALL',
        shapeIds: placedShapes.map((s) => s.id),
      });
      return true;
    },
    [
      doc,
      actorRef,
      readOnly,
      handleInsertImages,
      insertEmbed,
      insertLinkCard,
      insertTable,
      fillFromPickedCell,
      noteCellsLeftOut,
      textShapeFromClipboard,
      viewportCentre,
    ],
  );

  /**
   * Paste from a menu or the palette, which can only ask for the clipboard —
   * and are refused the one thing people most often copy outside a browser: a
   * file, from a folder. The browser hands that over on the paste keystroke
   * and nowhere else.
   *
   * So a paste that comes back with nothing says so, and waits: the keystroke
   * that follows lands where this one was meant to.
   */
  const pasteFromMenu = useCallback(
    async (at?: Point) => {
      pasteTargetRef.current = null;
      if (await pasteClipboard(at)) return;
      if (readOnly) return;

      pasteTargetRef.current = { at };
      setNotice(pasteNotice(Boolean(at)));
    },
    [pasteClipboard, readOnly],
  );

  const handlePaste = useCallback(() => pasteFromMenu(), [pasteFromMenu]);

  /**
   * Cmd/Ctrl+V. Read off the event there and then, since the browser empties
   * it as soon as the event is over, and landed where a menu's paste was left
   * waiting, if one was.
   */
  const handleKeyboardPaste = useCallback(
    (pasted: DataTransfer | null) => {
      const carried: CarriedPaste = {
        images: imageFilesFromDataTransfer(pasted),
        text: pasted?.getData('text/plain') ?? '',
        html: pasted?.getData('text/html') ?? '',
      };
      const target = pasteTargetRef.current;
      pasteTargetRef.current = null;
      setNotice((shown) => (isPasteNotice(shown) ? null : shown));

      void pasteClipboard(target?.at, carried);
    },
    [pasteClipboard],
  );

  /**
   * Paste where the pointer is as the row is picked, rather than beside the
   * original.
   *
   * The point is taken before the clipboard is asked for anything: the browser
   * may stop to ask permission first, and the pointer goes on moving while it
   * does. A pointer that is not over the board — the row was picked from the
   * keyboard with the mouse resting on the sidebar — has no "here" to offer,
   * so the paste lands in the middle of the view instead of out of sight.
   */
  const pointerSpot = useCallback((): Point => {
    const pointer = lastPointerPosition();
    const container = containerRef.current;
    let at = viewportCentre();

    if (pointer && container) {
      const rect = container.getBoundingClientRect();
      const overBoard =
        pointer.x >= rect.left &&
        pointer.x <= rect.right &&
        pointer.y >= rect.top &&
        pointer.y <= rect.bottom;
      if (overBoard) at = screenToWorld(pointer.x, pointer.y, container, camera);
    }
    return at;
  }, [lastPointerPosition, camera, viewportCentre]);

  const handlePasteHere = useCallback(
    () => pasteFromMenu(pointerSpot()),
    [pasteFromMenu, pointerSpot],
  );

  /** A new map from an outline, its centre on `at`, added as one step and selected. */
  const placeMindMapFromOutline = useCallback(
    (outline: ReturnType<typeof parseOutline>, at: Point, replacing?: string) => {
      if (!outline) return false;
      const { itemStyle: style, camera: view, dynamicSize } = actorRef.getSnapshot().context;
      const topics = mindMapFromOutline(
        outline,
        at,
        style,
        newShapeScale(view, dynamicSize),
        translate('mindMap.defaultCentre'),
        genId,
      );
      doc.breakUndoGroup();
      doc.batch(() => {
        if (replacing) doc.deleteShapes([replacing]);
        for (const topic of topics) doc.addShape(topic);
      });
      doc.breakUndoGroup();
      actorRef.send({ type: 'SELECT_ALL', shapeIds: topics[0] ? [topics[0].id] : [] });
      return true;
    },
    [actorRef, doc],
  );

  /**
   * Whatever words are on the clipboard as a new mind map, where the menu was
   * opened: an indented list as branches of branches, plain lines each a
   * branch of their own.
   */
  const handlePasteAsMindMap = useCallback(async () => {
    if (readOnly) return;
    const at = pointerSpot();
    let raw = '';
    try {
      raw = (await navigator.clipboard?.readText()) ?? '';
    } catch {
      // Refused, or not on offer here: said below as nothing to paste.
    }
    if (!placeMindMapFromOutline(parseOutline(raw), at)) {
      showToast(translate('mindMap.nothingToPaste'), 'warn');
    }
  }, [readOnly, pointerSpot, placeMindMapFromOutline, showToast]);

  /** The one text box selected, which Turn into mind map reads its list from. */
  const selectedTextBox = useMemo(() => {
    if (selectedIds.length !== 1 || lockedIds.has(selectedIds[0]!)) return null;
    const shape = shapes.find((s) => s.id === selectedIds[0]);
    return shape && isText(shape) && shape.text.trim() !== '' ? shape : null;
  }, [selectedIds, lockedIds, shapes]);

  /**
   * Ideas for the one topic selected, from the AI, hung under it in one step.
   * It is told the path down from the map's centre and what is under the
   * topic already, so the ideas fit where they go and repeat nothing. One of
   * the month's AI diagrams, given back if nothing comes.
   */
  const expandingRef = useRef(false);
  const handleExpandWithAi = useCallback(async () => {
    if (readOnly || selectedIds.length !== 1) return;
    if (local) {
      setSignUpReason('diagram');
      return;
    }
    if (!authToken || !accountHere || expandingRef.current) return;
    const forest = mindMapForest(doc.getShapes());
    const topic = forest.topics.get(selectedIds[0]!);
    if (!topic || topic.text.trim() === '') return;

    const path: string[] = [];
    const seen = new Set<string>([topic.id]);
    let above = topic.parentId === null ? undefined : forest.topics.get(topic.parentId);
    while (above && !seen.has(above.id)) {
      seen.add(above.id);
      path.unshift(above.text);
      above = above.parentId === null ? undefined : forest.topics.get(above.parentId);
    }
    const children = (forest.children.get(topic.id) ?? []).map((child) => child.text);
    const name = topic.text.replace(/\s+/g, ' ').trim();

    expandingRef.current = true;
    showToast(translate('mindMap.expanding', { topic: name }));
    try {
      const outcome = await expandTopic(
        authToken,
        { boardId, topic: topic.text, path, children },
        new AbortController().signal,
      );
      if (outcome.kind === 'refused') {
        const { code } = outcome.refusal;
        if (code === 'sign-in-required') setSignUpReason('diagram');
        else
          showToast(
            code === DIAGRAM_LIMIT_REACHED
              ? translate('mindMap.expandLimit')
              : translate('mindMap.expandFailed'),
            'warn',
          );
        return;
      }
      if (outcome.kind === 'cut') {
        showToast(translate('mindMap.expandCut'), 'warn');
        return;
      }
      diagrams.noteUsage(outcome.end.usage);
      track('mind_map_expanded', { ok: outcome.end.ok, ideas: outcome.ideas.length });
      // The topic may have gone while the ideas were on their way.
      const current = doc.getShapes();
      const still = current.find((shape) => shape.id === topic.id);
      if (!outcome.end.ok || outcome.ideas.length === 0 || !still || !isTopic(still)) {
        showToast(translate('mindMap.noNewIdeas', { topic: name }), 'warn');
        return;
      }
      const grown = topicsFromOutline(
        current,
        still.id,
        outcome.ideas.map((text) => ({ text, children: [] })),
        genId,
      );
      doc.breakUndoGroup();
      doc.batch(() => {
        if (still.collapsed === true) doc.updateShape(still.id, { collapsed: false });
        for (const idea of grown) doc.addShape(idea);
      });
      doc.breakUndoGroup();
      actorRef.send({ type: 'SELECT_ALL', shapeIds: grown.map((idea) => idea.id) });
      showToast(translate('mindMap.expanded', { count: grown.length, topic: name }));
    } catch {
      showToast(translate('mindMap.expandCut'), 'warn');
    } finally {
      expandingRef.current = false;
    }
  }, [
    readOnly,
    selectedIds,
    local,
    authToken,
    accountHere,
    doc,
    boardId,
    showToast,
    diagrams,
    actorRef,
  ]);

  /** The selected text box as a map, standing where it stood — one undo puts the text back. */
  const handleTurnIntoMindMap = useCallback(() => {
    if (readOnly || !selectedTextBox) return;
    const bounds = shapeBounds(selectedTextBox);
    placeMindMapFromOutline(
      parseOutline(selectedTextBox.text),
      { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 },
      selectedTextBox.id,
    );
  }, [readOnly, selectedTextBox, placeMindMapFromOutline]);

  const toggleGrid = useCallback(() => {
    preferences.set('showGrid', !preferences.values.showGrid);
  }, [preferences]);

  const toggleToolLock = useCallback(() => {
    preferences.set('toolLock', !preferences.values.toolLock);
  }, [preferences]);

  const toggleRandomColors = useCallback(() => {
    preferences.set('randomColors', !preferences.values.randomColors);
  }, [preferences]);

  const toggleSnapping = useCallback(() => {
    preferences.set('snapToObjects', !preferences.values.snapToObjects);
  }, [preferences]);

  const toggleMidpointSnapping = useCallback(() => {
    preferences.set('snapToMidpoints', !preferences.values.snapToMidpoints);
  }, [preferences]);

  const chooseInspector = useCallback(() => {
    preferences.set('floatingStyleBar', false);
  }, [preferences]);

  const chooseHalo = useCallback(() => {
    preferences.set('floatingStyleBar', true);
  }, [preferences]);

  const toggleArrowBinding = useCallback(() => {
    preferences.set('arrowBinding', !preferences.values.arrowBinding);
  }, [preferences]);

  const toggleFocusMode = useCallback(() => {
    preferences.set('focusMode', !preferences.values.focusMode);
  }, [preferences]);

  const toggleViewMode = useCallback(() => {
    preferences.set('viewMode', !preferences.values.viewMode);
  }, [preferences]);

  const toggleCanvasStats = useCallback(() => {
    preferences.set('canvasStats', !preferences.values.canvasStats);
  }, [preferences]);

  const toggleComments = useCallback(() => {
    preferences.set('showComments', !preferences.values.showComments);
  }, [preferences]);

  /** The local board has no account to spend diagrams from, so it asks for one. */
  const toggleDiagrams = useCallback(() => {
    if (local) {
      setSignUpReason('diagram');
      return;
    }
    // Minimized, the button brings the panel back rather than closing it.
    if (diagramsOpen && diagramsMinimized) setDiagramsMinimized(false);
    else {
      setDiagramsMinimized(false);
      setDiagramsOpen((open) => !open);
    }
  }, [local, diagramsOpen, diagramsMinimized]);
  // Back from the upgrade page it sent them to: the AI panel opens again.
  useEffect(() => {
    if (!local && takeAiPanelLink()) {
      setDiagramsMinimized(false);
      setDiagramsOpen(true);
    }
  }, [local]);
  const closeDiagrams = useCallback(() => {
    setDiagramsOpen(false);
    setDiagramsMinimized(false);
  }, []);
  const minimizeDiagrams = useCallback(() => setDiagramsMinimized(true), []);
  // Which diagrams are on the board is read off it while the panel is open.
  const boardShapeIds = useMemo(
    () => (diagramsOpen ? new Set(shapes.map((shape) => shape.id)) : EMPTY_IDS),
    [diagramsOpen, shapes],
  );
  const restoreDiagrams = useCallback(() => setDiagramsMinimized(false), []);
  const signInForDiagrams = useCallback(() => {
    window.location.assign(new URL('/login?next=/open', env.VITE_WEB_URL).toString());
  }, []);
  // Upgrading the open board's workspace, from the AI panel's limit and the
  // pricing page's links; Settings names the workspace it is showing.
  const navigate = useNavigate();
  // The page's back link returns to this board with whatever sent them there
  // (Settings at Billing, or the AI panel) open again.
  const upgradeWorkspace = useCallback(
    (workspaceId: string | null, via?: UpgradeVia) => {
      const target = new URLSearchParams();
      if (workspaceId) target.set('workspace', workspaceId);
      if (!local) {
        target.set('from', boardId);
        if (via) target.set('via', via);
      }
      navigate(`/upgrade?${target.toString()}`);
    },
    [navigate, local, boardId],
  );
  const showPlans = useCallback(
    () => upgradeWorkspace(boardSwitcher.workspaceId, 'ai'),
    [upgradeWorkspace, boardSwitcher.workspaceId],
  );
  // From the phone's account menu: going back lands on the board, nothing reopened.
  const upgradeFromMenu = useCallback(
    (workspaceId: string) => upgradeWorkspace(workspaceId),
    [upgradeWorkspace],
  );
  const upgradeFromHistory = useCallback(
    () => upgradeWorkspace(boardSwitcher.workspaceId),
    [upgradeWorkspace, boardSwitcher.workspaceId],
  );
  const upgradeFromSettings = useCallback(
    (workspaceId: string) => upgradeWorkspace(workspaceId, 'settings'),
    [upgradeWorkspace],
  );

  /**
   * Geometry from the stats panel, written as it arrives: once for a number
   * typed in, once for every step of a drag.
   *
   * A move or a resize from here is the same as one made with the pointer, so
   * the arrows attached to what changed are redrawn to follow it.
   */
  const handleStatsEdit = useCallback(
    (patches: readonly StatsPatch[]) => {
      for (const { id, patch } of patches) {
        doc.updateShape(id, patch as Partial<Shape>);
      }
      settleBoundArrowsInDocument(doc, new Set(patches.map((patch) => patch.id)));
    },
    [doc],
  );

  /**
   * The end of an edit from the stats panel. Frame membership settles here,
   * as it does on the release of a drag, and the edit becomes one undo step.
   */
  const handleStatsEditEnd = useCallback(
    (property: StatsProperty, ids: readonly string[]) => {
      const changes = membershipAfterStatsEdit(property, ids, doc.getShapes());
      for (const { id, frameId } of changes) {
        doc.updateShape(id, { frameId });
      }
      if (changes.length > 0) {
        for (const id of membersHiddenByTheirFrame(doc.getShapes())) {
          doc.bringToFront(id);
        }
      }
      doc.breakUndoGroup();
    },
    [doc],
  );

  // View mode outranks focus mode when both are on: it is the one that changes
  // what the canvas does, so it is the one to be shown and let go of first.
  const exitMode = useCallback(() => {
    if (preferences.values.viewMode) preferences.set('viewMode', false);
    else preferences.set('focusMode', false);
  }, [preferences]);

  // The machine decides what happens when a tool finishes, so it has to hold
  // the preference rather than reach for it — same channel the item style
  // travels on.
  useEffect(() => {
    actorRef.send({ type: 'SET_TOOL_LOCK', locked: preferences.values.toolLock });
  }, [actorRef, preferences.values.toolLock]);

  // Travels the same way, and for the same reason: the actions that make a
  // shape read it alongside the camera they already hold.
  useEffect(() => {
    actorRef.send({ type: 'SET_DYNAMIC_SIZE', enabled: preferences.values.dynamicSize });
  }, [actorRef, preferences.values.dynamicSize]);

  useEffect(() => {
    actorRef.send({ type: 'SET_RANDOM_COLORS', enabled: preferences.values.randomColors });
  }, [actorRef, preferences.values.randomColors]);

  // A phone puts a shape down with a tap as well as a drag.
  useEffect(() => {
    actorRef.send({ type: 'SET_TAP_TO_PLACE', enabled: phone });
  }, [actorRef, phone]);

  // Read-only takes the drawing tools off the toolbar; it has to take the one
  // in hand as well, or the next drag draws a shape the document then refuses.
  // View mode goes further and keeps only the hand, so that a press on the
  // canvas moves the board rather than outlining what is on it — whatever key
  // was pressed last, and whatever Escape hands back.
  useEffect(() => {
    if (viewMode) {
      if (activeTool !== VIEW_MODE_TOOL) {
        actorRef.send({ type: 'SELECT_TOOL', tool: VIEW_MODE_TOOL });
      }
    } else if (readOnly && !VIEW_ONLY_TOOLS.has(activeTool)) {
      actorRef.send({ type: 'SELECT_TOOL', tool: 'select' });
    }
  }, [actorRef, readOnly, viewMode, activeTool]);

  // Nothing stays outlined either: a selection is a promise of what the next
  // drag will move, and in view mode the next drag moves the board.
  useEffect(() => {
    if (viewMode || flowOn) actorRef.send({ type: 'DESELECT' });
  }, [actorRef, viewMode, flowOn]);

  useKeyboardShortcuts({
    onSelectTool: handleToolKey,
    onEditText: handleEditSelectedWords,
    // While a flow plays, Space plays and pauses it and Escape stops it.
    onEscape: flowOn ? flow.exit : handleEscape,
    onSpaceDown: flowOn ? flow.spaceDown : handleSpaceDown,
    onSpaceUp: flowOn ? flow.spaceUp : handleSpaceUp,
    onZoomIn: handleZoomIn,
    onZoomOut: handleZoomOut,
    onResetView: handleZoomTo100,
    onDelete: handleDelete,
    onSelectAll: handleSelectAll,
    onUndo: handleUndo,
    onRedo: handleRedo,
    // While a flow plays, left and right step back and on through it.
    onNudge: flowOn ? stepFlowBy : handleNudge,
    onBringForward: handleBringForward,
    onSendBackward: handleSendBackward,
    onBringToFront: handleBringToFront,
    onSendToBack: handleSendToBack,
    onDuplicate: handleDuplicate,
    onFlipHorizontal: handleFlipHorizontal,
    onFlipVertical: handleFlipVertical,
    onEditLink: handleEditLink,
    onToggleLock: handleToggleLock,
    onHide: handleHide,
    onList: handleListKey,
    onZoomTo100: handleZoomTo100,
    onZoomToFit: handleZoomToFit,
    onZoomToSelection: handleZoomToSelection,
    onCopy: handleCopy,
    onCopyAsPng: handleCopyAsPng,
    onCut: handleCut,
    onPaste: handleKeyboardPaste,
    onShowHelp: handleShowHelp,
    onToggleTheme: toggleTheme,
    onToggleGrid: toggleGrid,
    onToggleSnapping: toggleSnapping,
    onToggleToolLock: toggleToolLock,
    onToggleFocusMode: toggleFocusMode,
    onToggleViewMode: toggleViewMode,
    onToggleCanvasStats: toggleCanvasStats,
    onAddSlide: addSlide,
    onToggleComments: toggleComments,
    onOpenFile: openBoardFile,
    onSaveFile: saveBoardFileToDisk,
    onExportImage: showExport,
    onFind: search.openSearch,
    onCommandPalette: togglePalette,
    onGrowMindMap: handleGrowSelectedTopic,
    // The dialogs own the keyboard while they're up, so ⌘O can't stack a
    // second picker on top of an unanswered replace confirmation.
    //
    // The palette is in this list for a sharper reason than the rest: the
    // modifier combos below are matched before the typing check that would
    // otherwise spare them, so without it a ⌘S typed into the search field
    // would save the board instead of reaching the field.
    disabled:
      helpOpen ||
      exportOpen ||
      shareOpen ||
      signUpReason !== null ||
      settingsOpen ||
      paletteOpen ||
      // The menu moves between its rows with the arrow keys, which would
      // otherwise nudge the selection it was opened on as well.
      contextMenuOpen ||
      resetOpen ||
      pendingReplace !== null ||
      notice !== null ||
      accessRevoked ||
      // The slides have the keys while they are presented.
      presenting ||
      // The board is out of sight under an earlier version of itself.
      lookingBack,
    // The notice that asks for the paste keystroke has to be able to get it.
    pasteWhileDisabled: isPasteNotice(notice),
  });

  /**
   * Everything the palette can run. The handlers are the same ones the
   * keyboard already dispatches to, so a command cannot drift from the
   * shortcut that does the same thing.
   */
  const commands = useEditorCommands(
    {
      selectTool: handleToolChange,
      zoomIn: handleZoomIn,
      zoomOut: handleZoomOut,
      zoomTo100: handleZoomTo100,
      zoomToFit: handleZoomToFit,
      zoomToSelection: handleZoomToSelection,
      toggleTheme,
      toggleFocusMode,
      toggleViewMode,
      toggleCanvasStats,
      toggleComments,
      toggleDiagrams,
      toggleSlides,
      addSlide,
      slideTemplates: showSlideTemplates,
      saveSlideTemplate: showSaveSlides,
      startPresentation,
      playFlow: flow.enter,
      undo: handleUndo,
      redo: handleRedo,
      cut: handleCut,
      copy: handleCopy,
      paste: handlePaste,
      duplicate: handleDuplicate,
      flipHorizontal: handleFlipHorizontal,
      flipVertical: handleFlipVertical,
      editLink: handleEditLink,
      copyLinkToSelection: handleCopyLinkToSelection,
      copyAsPng: handleCopyAsPng,
      copyAsSvg: handleCopyAsSvg,
      copyAsText: handleCopyAsText,
      copyAsMermaid: handleCopyAsMermaid,
      copyAsJson: handleCopyAsJson,
      toggleLock: handleToggleLock,
      unlockAll: handleUnlockAll,
      hideSelection: handleHide,
      showAll: handleShowAll,
      addToLibrary: handleAddToLibrary,
      bindText: handleBindText,
      unbindText: handleUnbindText,
      wrapTextInContainer: handleWrapText,
      deleteSelection: handleDelete,
      selectAll: handleSelectAll,
      bringForward: handleBringForward,
      sendBackward: handleSendBackward,
      bringToFront: handleBringToFront,
      sendToBack: handleSendToBack,
      open: openBoardFile,
      saveTo: saveBoardFileToDisk,
      exportImage: showExport,
      renameBoard: handleRenameBoard,
      liveCollaboration: showShare,
      copyLink: handleCopyBoardLink,
      versionHistory: showHistory,
      resetCanvas: showReset,
      findOnCanvas: search.openSearch,
      help: handleShowHelp,
      settings: showSettings,
      signOut: showSignOut,
    },
    {
      readOnly,
      viewMode,
      selectionCount: selectedIds.length,
      editableSelectionCount: editableIds.length,
      canFlipSelection: canFlip,
      shapeCount: shapes.length,
      canUndo,
      canRedo,
      canRename,
      canUseLibrary: libraryEnabled,
      canCopyAs,
      canCopyAsPng,
      canCopyAsText,
      canCopyAsMermaid,
      slideCount: slides.length,
      canShareLinks: runsSharing,
      hasAccount: !local,
      canSeeHistory,
      canBindText,
      canUnbindText,
      canWrapText,
    },
  );

  const handleCommitText = useCallback(
    (text: string) => {
      const snap = actorRef.getSnapshot();
      const pos = snap.context.textEditingAt;
      const editingId = snap.context.editingTextShapeId;
      const trimmed = text.trim();

      if (editingId) {
        const editing = doc.getShapes().find((shape) => shape.id === editingId);
        if (editing && isTopic(editing)) {
          // Held selected afterwards, as a text box just typed is. One left
          // empty is gone, and its parent is picked up again instead — where
          // the next Tab or Enter carries on from.
          const kept = settleTopicText(editing, text);
          actorRef.send({ type: 'COMMIT_TEXT', text, ...(kept && { shapeId: editingId }) });
          const held = kept ? editingId : editing.parentId;
          if (held && doc.getShapes().some((shape) => shape.id === held)) {
            actorRef.send({ type: 'SELECT_ALL', shapeIds: [held] });
          }
          return;
        }
        if (editing && isNote(editing)) {
          // Kept however little is on it: an empty note is still a note,
          // put down to be written on. Held selected, as text just typed is.
          if (text !== editing.text) {
            doc.updateShape(editingId, { text });
            // Words that grew the paper move the arrows attached to it.
            settleBoundArrowsInDocument(doc, new Set([editingId]));
          }
          actorRef.send({ type: 'COMMIT_TEXT', text, shapeId: editingId });
          return;
        }
        if (editing && isArrow(editing)) {
          // Trimmed, because a centred caption hangs off its own trailing
          // space — and emptied out it leaves the arrow, which was never the
          // label's to delete.
          doc.updateShape(editingId, { label: trimmed });
        } else if (editing && isTextContainer(editing)) {
          // Trimmed for the same reason, and emptied out it leaves the shape.
          // Grown, in the same write, to hold what was written; given the
          // panel's font the first time it is written in.
          const written = fitShapeToText(withTypedWords(editing, trimmed));
          doc.updateShape(editingId, {
            label: trimmed,
            ...(editing.fontFamily === undefined && { fontFamily: written.fontFamily }),
            ...(editing.fontSize === undefined && { fontSize: written.fontSize }),
            x: written.x,
            y: written.y,
            width: written.width,
            height: written.height,
          });
          // A box grown to hold its words moves the arrows attached to it.
          settleBoundArrowsInDocument(doc, new Set([editingId]));
        } else if (trimmed) {
          doc.updateShape(editingId, { text });
          // A quote or code grown by its words moves the arrows attached to it.
          if (editing && isText(editing) && editing.block) {
            settleBoundArrowsInDocument(doc, new Set([editingId]));
          }
        } else {
          // Editing an existing text shape down to empty deletes it.
          doc.deleteShapes([editingId]);
        }
      } else if (pos && trimmed) {
        const { strokeColor, opacity, fontFamily, fontSize, textAlign } = snap.context.itemStyle;
        const textShape = createText({
          id: genId(),
          x: pos.x,
          y: pos.y,
          text,
          // New text takes whatever the properties panel is showing.
          strokeColor,
          opacity,
          fontFamily,
          fontSize,
          textAlign,
          // From the machine rather than the render closure, so the text is
          // committed at the zoom the caret was actually placed at.
          scale: newShapeScale(snap.context.camera, snap.context.dynamicSize),
        });
        doc.addShape(textShape);
        // The id travels with the commit so the machine can hold the new text
        // selected on its way back to select. Only for text that was just
        // made: editing an existing shape is not a tool finishing its work.
        actorRef.send({ type: 'COMMIT_TEXT', text, shapeId: textShape.id });
        return;
      }

      actorRef.send({ type: 'COMMIT_TEXT', text });
    },
    [actorRef, doc, settleTopicText, withTypedWords],
  );

  const handleCancelText = useCallback(() => actorRef.send({ type: 'CANCEL_TEXT' }), [actorRef]);

  /** What both style surfaces edit with — the docked panel and the floating bar alike. */
  /**
   * Slides the board so the selection sits in what the phone's style panel
   * leaves clear — beside it, between the top bar and the actions row — so
   * every change it makes can be watched as it is made.
   */
  const keepSelectionBesideStylePanel = useCallback(() => {
    const root = editorRef.current;
    const board = containerRef.current?.getBoundingClientRect();
    const rect = computeBoundingRect(selectedShapes);
    if (!root || !board || !rect) return;
    const panel = root.querySelector('.cf-properties-container')?.getBoundingClientRect();
    const dock = root.querySelector('.cf-bottom-dock--phone')?.getBoundingClientRect();
    const topBar = root.querySelector('.cf-top-right-dock')?.getBoundingClientRect();
    if (!panel || !dock) return;
    // Inset by a handle's width as well, so the selection's handles land on
    // screen with it.
    const next = cameraKeepingInView(rect, cameraRef.current, {
      left: 20,
      top: (topBar ? topBar.bottom - board.top : 0) + 20,
      right: panel.left - board.left - 20,
      bottom: dock.top - board.top - 20,
    });
    if (next) glideCamera(next);
  }, [glideCamera, selectedShapes]);

  const togglePhoneStyle = useCallback(() => {
    // Measured once the panel is on screen: two frames, one to render it and
    // one to lay it out.
    if (!phoneStyleOpen) {
      requestAnimationFrame(() => requestAnimationFrame(keepSelectionBesideStylePanel));
    }
    setPhoneStyleOpen(!phoneStyleOpen);
  }, [phoneStyleOpen, keepSelectionBesideStylePanel]);

  const tableColor = accent === 'blue' ? SELECTION_COLOR : selectionColorFor(accent);
  /** Give quotes, dates or code of one kind these settings, as one step to undo. */
  const changeBlocks = (ids: readonly string[], block: TextBlock) => {
    const changed = new Set<string>();
    doc.batch(() => {
      for (const shape of doc.getShapes()) {
        if (!ids.includes(shape.id) || !isBlock(shape, block.type)) continue;
        doc.updateShape(shape.id, {
          block,
          // A date's words are how its day is written.
          ...(block.type === 'date' && { text: writtenDay(block.day, block.format, locale) }),
        });
        changed.add(shape.id);
      }
      settleBoundArrowsInDocument(doc, changed);
    });
    doc.breakUndoGroup();
  };
  const pickedDateShape =
    dayPickerId && !readOnly ? shapes.find((s) => s.id === dayPickerId) : null;
  const pickedDate =
    pickedDateShape && isBlock(pickedDateShape, 'date') && !lockedIds.has(pickedDateShape.id)
      ? pickedDateShape
      : null;
  const pickedDateBox = (() => {
    if (!pickedDate) return null;
    const bounds = shapeBounds(pickedDate);
    return {
      left: (bounds.x - camera.x) * camera.zoom,
      top: (bounds.y - camera.y) * camera.zoom,
      width: bounds.width * camera.zoom,
      height: bounds.height * camera.zoom,
    };
  })();
  /** The selected quotes, dates or code, when that is all that is selected. */
  const blockChoices: BlockChoices | null = (() => {
    const first = selectedShapes[0];
    if (readOnly || !first || !isText(first) || !first.block) return null;
    const { type } = first.block;
    if (!selectedShapes.every((shape) => isBlock(shape, type))) return null;
    return {
      value: first.block,
      onChange: (block) => changeBlocks(editableIds, block),
      onPickDay: selectedShapes.length === 1 ? () => setDayPickerId(first.id) : undefined,
    };
  })();
  const styleSurfaceProps = {
    block: blockChoices,
    style: propertyStyle,
    shapeKinds: propertyShapeKinds,
    hasText: propertyHasText,
    cornerless: propertyCornerless,
    shapeOutline: propertyOutline,
    onReshape: handleReshape,
    list: listKind !== undefined ? { value: listKind, onChange: handleListChange } : null,
    canReorder: editableIds.length > 0,
    onStyleChange: handleStyleChange,
    layerActions: {
      onSendToBack: handleSendToBack,
      onSendBackward: handleSendBackward,
      onBringForward: handleBringForward,
      onBringToFront: handleBringToFront,
    },
    onPickFromBoard: handlePickFromBoard,
    getBoardColors: () => boardColors(doc.getShapes()),
    darkMode: resolvedTheme === 'dark',
    bucket: editingBucket,
    table: cells.table && {
      header: cells.table.header,
      columns: cells.table.columns.length,
      rows: cells.table.rows.length,
      onHeader: (header: TableHeader) =>
        changeTable(cells.table!.id, (table) => ({ ...table, header })),
      onColumns: (count: number) =>
        changeTable(cells.table!.id, (table) => withTrackCount(table, 'column', count, genId)),
      onRows: (count: number) =>
        changeTable(cells.table!.id, (table) => withTrackCount(table, 'row', count, genId)),
      cell: pickedCell && {
        color: tableCellColor(cells.table, pickedCell.row, pickedCell.column),
        onColor: (color: string | null, transient: boolean) => {
          const rowId = cells.table!.rows[pickedCell.row]!.id;
          const columnId = cells.table!.columns[pickedCell.column]!.id;
          changeTable(
            cells.table!.id,
            (table) => withTableCellColor(table, rowId, columnId, color),
            transient,
          );
        },
      },
    },
  };

  return (
    <div
      ref={editorRef}
      className="cf-editor"
      data-theme={resolvedTheme}
      // Read by global.css, which moves the chrome to the phone's edges.
      data-phone={phone ? '' : undefined}
      data-reduce-motion={reduceMotion ? '' : undefined}
      // A phone's find bar takes the whole top row while it is open.
      data-searching={search.open && (phone || width < FIND_BAR_TOP_ROW_WIDTH) ? '' : undefined}
      // Read by global.css, which hides the sidebar on it. The chrome drawn
      // below is simply left out of the tree instead.
      data-chrome-hidden={chromeHidden ? '' : undefined}
      data-slides-open={slidesShown ? '' : undefined}
      data-history-open={historyShown ? '' : undefined}
      data-presenting={presenting ? '' : undefined}
      // Read by global.css too: the sidebar steps aside while the diagrams
      // panel is open, and is back once it is closed or minimized.
      data-diagrams-open={
        diagramsOpen && !diagramsMinimized && !chromeHidden && canDiagram && !local ? '' : undefined
      }
      style={
        {
          position: 'fixed',
          inset: 0,
          overflow: 'hidden',
          // Overrides the neutral default in cursors.css for the whole editor.
          ...(pointerCursor ? { '--cursor-select': pointerCursor } : {}),
          // The slides panel's measured width, for it and the style panel beside it.
          '--cf-slides-width': `${slidesWidth}px`,
          // Settings ▸ Appearance's accent, over the theme's blue.
          ...(accent === 'blue' ? {} : accentThemeVars(accent, resolvedTheme === 'dark')),
        } as React.CSSProperties
      }
    >
      <SidebarProvider defaultOpen={sidebarDefaultOpen} className="h-full min-h-0">
        <AppSidebar
          onOpenBilling={openBillingFor}
          onUpgrade={upgradeFromMenu}
          boardShapes={shownShapes}
          peopleHere={Math.max(1, roster.length)}
          library={
            phone && libraryEnabled
              ? {
                  count: library.items.length + PACK_ITEM_COUNT,
                  open: () => {
                    // Its last word would sit over the sheet's bar.
                    clearPhoneBanner();
                    setPhoneLibraryOpen(true);
                  },
                }
              : undefined
          }
          libraryRow={
            libraryEnabled && !phone ? (
              <LibraryMenu
                library={library}
                darkMode={resolvedTheme === 'dark'}
                canAdd={selectedIds.length > 0}
                canPlace={!readOnly}
                onAdd={handleAddToLibrary}
                onPlace={placeLibraryItem}
                onNotify={showToast}
                container={editorRoot}
              />
            ) : undefined
          }
          boardSwitcher={sidebarSwitcher}
          user={chromeUser}
          theme={theme}
          onThemeChange={setTheme}
          surfaceTheme={presenceTheme}
          preferences={preferences}
          portalContainer={editorRoot}
          /* A menu item goes live by being given a handler here; anything
             without one renders disabled with a "Soon" badge, so the menu stays
             complete while the features behind it land. */
          actions={{
            renameBoard: canRename ? handleRenameBoard : null,
            open: openBoardFile,
            saveTo: saveBoardFileToDisk,
            exportImage: showExport,
            liveCollaboration: showShare,
            // Left out for anyone who does not run the board's sharing.
            copyLink: runsSharing ? handleCopyBoardLink : false,
            /* Live on an empty board too — it recentres the view as well as
               clearing, so it always does something. Null for a viewer, whose
               edits the document refuses anyway. */
            versionHistory: canSeeHistory ? showHistory : false,
            resetCanvas: readOnly ? null : showReset,
            commandPalette: togglePalette,
            findOnCanvas: search.openSearch,
            help: handleShowHelp,
            // The local board has no account to set up or leave; it offers
            // one, or the account's own boards to someone signed in.
            settings: local ? false : showSettings,
            privacyChoices: local ? false : showPrivacyChoices,
            signOut: local ? false : showSignOut,
            ...(local &&
              (signedIn
                ? { yourBoards: () => leaveForAccount('yourBoards') }
                : {
                    signIn: () => leaveForAccount('signIn'),
                    signUp: () => leaveForAccount('signUp'),
                  })),
          }}
        />

        {/* The canvas and everything floating over it. Positioned, so the
            chrome inside anchors to the space left of the sidebar rather than
            to the window — and measured, so the canvas resizes with it. Clipped
            rather than hidden: a hidden box still scrolls, and focusing a field
            drawn past its edge (a new topic off-screen) slid the whole canvas up. */}
        <SidebarInset className="relative min-w-0 overflow-clip md:peer-data-[variant=inset]:border md:peer-data-[variant=inset]:border-sidebar-border">
          <div ref={containerRef} className="cf-board absolute inset-0">
            {/* Around the canvas alone, so a right-click on the chrome floating
                over it still gets the browser's own menu, or none. Rows go live
                by being given a handler here; the rest read "Soon". */}
            <CanvasContextMenu
              target={contextMenuTarget}
              readOnly={readOnly}
              canShareLinks={runsSharing}
              mindMap={selectionHasTopic}
              canHideLikes={canHideLikes}
              moveTo={moveToBoards}
              open={contextMenuOpen}
              onOpenChange={handleContextMenuOpenChange}
              container={editorRoot}
              phone={phone}
              actions={{
                // Locked shapes can be copied and duplicated — the copies come
                // out unlocked — but nothing that would change them is offered.
                selectBranch: selectionHasTopic ? handleSelectBranch : null,
                expandWithAi:
                  selectedIds.length === 1 && selectionHasTopic && editableIds.length === 1
                    ? () => void handleExpandWithAi()
                    : null,
                cut: editableIds.length > 0 ? handleCut : null,
                copy: selectedIds.length > 0 ? handleCopy : null,
                paste: handlePaste,
                pasteHere: handlePasteHere,
                pasteAsMindMap: handlePasteAsMindMap,
                turnIntoMindMap: selectedTextBox ? handleTurnIntoMindMap : null,
                duplicate: selectedIds.length > 0 ? handleDuplicate : null,
                flipHorizontal: canFlip ? handleFlipHorizontal : null,
                flipVertical: canFlip ? handleFlipVertical : null,
                // A link belongs to one shape, as its box does.
                addLink:
                  selectedIds.length === 1 && editableIds.length === 1 ? handleEditLink : null,
                copyLinkToSelection: selectedIds.length > 0 ? handleCopyLinkToSelection : null,
                // The account's, not the board's: a viewer may keep things too.
                addToLibrary: libraryEnabled && selectedIds.length > 0 ? handleAddToLibrary : null,
                copyAsPng: canCopyAsPng ? handleCopyAsPng : null,
                copyAsSvg: canCopyAs ? handleCopyAsSvg : null,
                copyAsText: canCopyAsText ? handleCopyAsText : null,
                copyAsMermaid: canCopyAsMermaid ? handleCopyAsMermaid : null,
                copyAsJson: canCopyAs ? handleCopyAsJson : null,
                convertToEmbed: canConvertToEmbed ? handleConvertToEmbed : null,
                convertToBookmark: canConvertToLinkCard ? handleConvertToLinkCard : null,
                bindText: canBindText ? handleBindText : null,
                unbindText: canUnbindText ? handleUnbindText : null,
                wrapTextInContainer: canWrapText ? handleWrapText : null,
                exportImage: showExport,
                bringToFront: editableIds.length > 0 ? handleBringToFront : null,
                bringForward: editableIds.length > 0 ? handleBringForward : null,
                sendBackward: editableIds.length > 0 ? handleSendBackward : null,
                sendToBack: editableIds.length > 0 ? handleSendToBack : null,
                lock: selectedIds.length > 0 ? handleToggleLock : null,
                unlockAll: shapes.length > 0 ? handleUnlockAll : null,
                hide: selectedIds.length > 0 ? handleHide : null,
                showAll: shapes.length > 0 ? handleShowAll : null,
                deleteSelection: editableIds.length > 0 ? handleDelete : null,
                selectAll: shapes.length > 0 ? handleSelectAll : null,
                showGrid: toggleGrid,
                snapToObjects: toggleSnapping,
                snapToMidpoints: toggleMidpointSnapping,
                arrowBinding: toggleArrowBinding,
                focusMode: toggleFocusMode,
                viewMode: toggleViewMode,
                canvasStats: toggleCanvasStats,
                showComments: toggleComments,
                showLikes: toggleLikesHidden,
                commandPalette: togglePalette,
                stylePanelInspector: chooseInspector,
                stylePanelHalo: chooseHalo,
              }}
              checks={{
                showGrid: preferences.values.showGrid,
                snapToObjects: preferences.values.snapToObjects,
                snapToMidpoints: preferences.values.snapToMidpoints,
                arrowBinding: preferences.values.arrowBinding,
                focusMode: preferences.values.focusMode,
                viewMode,
                canvasStats: preferences.values.canvasStats,
                showComments: preferences.values.showComments,
                showLikes: !likes.hidden,
                stylePanelInspector: !preferences.values.floatingStyleBar,
                stylePanelHalo: preferences.values.floatingStyleBar,
              }}
              labels={{
                addLink:
                  linkShape && isEmbed(linkShape)
                    ? t('embeds.editLink')
                    : linkShape?.link
                      ? t('commands.editLink')
                      : t('contextMenu.addLink'),
                lock: selectionLocked ? t('lock.unlock') : t('contextMenu.lock'),
              }}
              onCloseAutoFocus={handleMenuCloseAutoFocus}
            >
              {/* Filling the container, as CanvasStack did before it was
                  wrapped, so the canvas still sizes to the space it has. */}
              <div className="absolute inset-0">
                <CanvasStack
                  shapes={shapesForRender}
                  dragPreview={dragPreview}
                  pendingErasureIds={pendingErasureIds}
                  editingFrameIds={editingFrameIds}
                  bareFrames={presenting}
                  shapeOverrides={presenting ? presentation.overrides : entrancePreview.overrides}
                  editingLabelId={editingArrow?.id ?? editingContainer?.id}
                  editingTopicId={editingTopic?.id}
                  editingNoteId={editingNote?.id}
                  editingCell={editingCell}
                  newElement={shownNewElement}
                  selectedIds={selectedIdsForRender}
                  marquee={marquee}
                  images={boardPictures.cache}
                  imageRevision={pictureRevision}
                  fontRevision={fontRevision}
                  darkMode={resolvedTheme === 'dark'}
                  handleSize={phone ? PHONE_HANDLE_SIZE : undefined}
                  selectionColor={accent === 'blue' ? undefined : selectionColorFor(accent)}
                  onDropFiles={readOnly ? undefined : handleInsertImages}
                  onDropLibraryItem={readOnly ? undefined : handleDropLibraryItem}
                  activeTool={activeTool}
                  camera={camera}
                  getCamera={getLiveCamera}
                  isSpacePressed={isSpacePressed}
                  onPointerDown={
                    presenting
                      ? presentation.pointerDown
                      : flowOn
                        ? flow.pointerDown
                        : handlePointerDown
                  }
                  onPointerMove={
                    presenting
                      ? presentation.pointerMove
                      : flowOn
                        ? flow.pointerMove
                        : handlePointerMove
                  }
                  onPointerUp={
                    presenting
                      ? presentation.pointerUp
                      : flowOn
                        ? flow.pointerUp
                        : handlePointerLift
                  }
                  longPressMenu={!presenting && !flowOn && activeTool === 'select'}
                  toolCursor={
                    presenting
                      ? 'default'
                      : flowOn
                        ? flow.dragging
                          ? 'grabbing'
                          : flow.hovered
                            ? 'pointer'
                            : 'grab'
                        : activeTool === 'bucket'
                          ? bucketCursorValue(pourColor, resolvedTheme === 'dark')
                          : activeTool === 'select'
                            ? (selectCursor ?? undefined)
                            : undefined
                  }
                  onPointerAbandon={
                    presenting
                      ? presentation.pointerCancel
                      : flowOn
                        ? flow.pointerCancel
                        : handlePointerAbandon
                  }
                  onPointerCancel={
                    presenting
                      ? presentation.pointerCancel
                      : flowOn
                        ? flow.pointerCancel
                        : handlePointerCancel
                  }
                  onContextPress={presenting || flowOn ? undefined : handleContextPress}
                  onDoubleClick={presenting || flowOn ? ignorePress : handleDoubleClick}
                  // The slide stays put while it is presented: no wheel, no pinch.
                  onWheelZoom={presenting ? ignorePress : handleWheelZoom}
                  onWheelPan={presenting ? ignorePress : handleWheelPan}
                  isPanning={isPanning}
                  backgroundColor={canvasBackgroundFor(presenceTheme)}
                  showGrid={preferences.values.showGrid && !presenting}
                  searchHighlights={search.highlights}
                  snapGuides={snapGuides}
                  bindingHint={bindingHint}
                  hoveredHandleId={hoveredHandleId}
                  lockedIds={lockedIds}
                  lockHighlightIds={padlock ? padlock.ids : undefined}
                  peersRef={peersRef}
                  subscribePeers={subscribe}
                  onPointerHover={flowOn ? handleFlowHover : handlePointerHover}
                  penMode={preferences.values.penMode}
                  onPenDetected={handlePenDetected}
                  touchNavigation={presenting ? undefined : touchNavigation}
                  overEmbed={!flowOn && embedClickTool && hoveredEmbedId !== null}
                />
                {stylePick && (
                  <BucketEyedropper
                    getCanvas={getBoardCanvas}
                    ground={canvasBackgroundFor(presenceTheme)}
                    darkMode={resolvedTheme === 'dark'}
                    initialPoint={null}
                    onPick={(color) => {
                      stylePick(color);
                      closeStylePick();
                    }}
                    onCancel={closeStylePick}
                  />
                )}
                {pipetteOpen && (
                  <BucketEyedropper
                    getCanvas={getBoardCanvas}
                    ground={canvasBackgroundFor(presenceTheme)}
                    darkMode={resolvedTheme === 'dark'}
                    initialPoint={pagePointerRef.current}
                    onPick={handlePipettePick}
                    onCancel={closePipette}
                  />
                )}
              </div>
            </CanvasContextMenu>

            {waitingForBoard && <BoardLoading overlay />}

            {/* The page of every embed on screen, live over its card. Under
                the link badges and the comment pins, which belong to the
                shapes rather than to the pages. */}
            <EmbedLayer
              shapes={shownShapes}
              camera={camera}
              board={screen}
              activeId={activeEmbedId}
              hoveredId={embedClickTool ? hoveredEmbedId : null}
            />

            {/* Placing an embed: the hint while the tool is in hand, the box
                being dragged out, and the field for its link. */}
            <EmbedPlacer
              armed={activeTool === 'embed'}
              frame={
                embedDraft
                  ? embedScreenBox(
                      {
                        x: Math.min(embedDraft.from.x, embedDraft.to.x),
                        y: Math.min(embedDraft.from.y, embedDraft.to.y),
                        width: Math.abs(embedDraft.to.x - embedDraft.from.x),
                        height: Math.abs(embedDraft.to.y - embedDraft.from.y),
                      },
                      camera,
                    )
                  : embedPlacement && 'box' in embedPlacement
                    ? embedScreenBox(embedPlacement.box, camera)
                    : null
              }
              field={
                embedPlacement && 'box' in embedPlacement
                  ? { anchor: embedScreenBox(embedPlacement.box, camera), editing: null }
                  : embedEditingShape
                    ? {
                        anchor: embedScreenBox(embedEditingShape, camera),
                        editing: embedEditingShape.url,
                      }
                    : null
              }
              board={screen}
              onSubmit={handleEmbedLink}
              onSubmitCard={handleLinkCardFromField}
              onCancel={cancelEmbedPlacement}
            />

            {selectedTopic && (
              <TopicHandles
                topic={selectedTopic.topic}
                camera={camera}
                isRoot={selectedTopic.isRoot}
                growth={selectedTopic.growth}
                bothWays={selectedTopic.bothWays}
                hasBranches={selectedTopic.hasBranches}
                onGrow={(growth, side) => growMindMap(selectedTopic.topic.id, growth, side)}
                onFold={() => {
                  doc.breakUndoGroup();
                  doc.updateShape(selectedTopic.topic.id, { collapsed: true });
                }}
              />
            )}

            {selectedNote && (
              <NoteHandles
                note={selectedNote}
                camera={camera}
                onAdd={(side) => openNoteBeside(selectedNote.id, side)}
              />
            )}

            {openTable && !typingOnPhone && (
              <TableHandles
                table={openTable}
                cell={pickedCell}
                camera={camera}
                color={tableColor}
                onChange={changeTable}
                onStep={() => doc.breakUndoGroup()}
                genId={genId}
                container={editorRoot}
              />
            )}
            {!presenting && (
              <PeerCells
                shapes={shapesForRender}
                typing={peerTyping}
                camera={camera}
                colorOf={(id, chosen) => presenceColorFor(id, presenceTheme, chosen)}
              />
            )}
            {openTable && cellTyping && pickedCell && (
              <CellEditor
                key={cellTyping.cell}
                table={openTable}
                row={pickedCell.row}
                column={pickedCell.column}
                camera={camera}
                darkMode={resolvedTheme === 'dark'}
                text={cellTyping.text}
                label={t('tables.cell', {
                  row: pickedCell.row + 1,
                  column: pickedCell.column + 1,
                })}
                onChange={cells.type}
                onCommit={() => commitCell(cellTyping.cell)}
                onCarryOn={cells.carryOn}
              />
            )}

            {/* A heart at the foot of every note, to like it with. Board
                content, so still up with the chrome away. */}
            <NoteLikeHearts
              notes={likeableNotes}
              dragPreview={dragPreview}
              camera={camera}
              board={screen}
              likes={likes}
              userId={userId}
              canLike={!readOnly && user !== null}
              onToggle={toggleNoteLike}
            />

            {activeTool === 'select' && !readOnly && !flowOn && !isReachingGesture && (
              <ListTicks
                shapes={shownShapes}
                index={spatialIndex}
                lockedIds={lockedIds}
                editingId={editingTextShapeId}
                camera={camera}
                board={screen}
                onToggle={handleTick}
              />
            )}

            {/* Run and Copy, in the corner of every code block. Not while a flow plays
                or slides are shown, when a press is for those. */}
            {!flowOn && !presenting && (
              <CodeButtons
                shapes={shownShapes}
                dragPreview={dragPreview}
                index={spatialIndex}
                camera={camera}
                board={screen}
                dark={resolvedTheme === 'dark'}
              />
            )}

            {pickedDate && pickedDateBox && (
              <DayPicker
                key={pickedDate.id}
                day={pickedDate.block.day}
                anchor={pickedDateBox}
                container={editorRoot}
                onPick={(day) => {
                  changeBlocks([pickedDate.id], { ...pickedDate.block, day });
                  setDayPickerId(null);
                }}
                onClose={() => setDayPickerId(null)}
              />
            )}

            {/* A badge on the corner of every linked shape on screen, which
                opens its link. Under the comment pins, and still up with the
                chrome away — a link is part of what is on the board. */}
            <LinkBadges
              shapes={shownShapes}
              camera={camera}
              board={screen}
              except={selectedIds.length === 1 ? selectedIds[0]! : null}
              onFollow={handleFollowLink}
            />

            {/* Comments: a pin for every thread, and what opens from one. Drawn
                before the laser and the cursors so both pass over the pins.
                Still up with the chrome away — a comment is part of what is
                on the board, not part of the frame around it. */}
            {preferences.values.showComments && !presenting && (
              <CommentsLayer
                threads={comments.threads}
                unread={unreadThreads}
                store={comments.store}
                shapes={shapes}
                camera={camera}
                board={screen}
                user={commentAuthor}
                canComment={!readOnly && commentAuthor !== null}
                photos={commentPhotos}
                theme={presenceTheme}
                people={mentionable}
                container={editorRoot}
                pending={commenting.pending}
                openThreadId={commenting.openThreadId}
                onOpenThread={commenting.openThread}
                onClosePending={commenting.closePending}
                onPosted={finishCommenting}
                targetAt={commentTargetHere}
                onMentioned={reportCommentMentions}
              />
            )}

            {/* Laser trails, ours and everyone's. Outside CanvasStack for the
          same reason the cursors are, and painted by its own frame loop so a
          fading trail never re-renders the scene. */}
            <LaserLayer trails={laser} camera={camera} width={width} height={height} />

            {/* Presenting: everything but the slide dark, and the bar that
                moves through the deck. */}
            {presentation.hole && (
              <PresentMask
                hole={presentation.hole}
                camera={camera}
                title={
                  presentSettings.title && presentation.slide
                    ? frameLabel(presentation.slide)
                    : undefined
                }
              />
            )}
            {presenting && (
              <PresentBar
                presentation={presentation}
                watching={watched ? presenterName : null}
                onPresenterView={phone ? undefined : togglePresenterView}
                viewOpen={viewShown}
                inset={viewShown ? viewWidth : 0}
                settings={presentSettings}
                canChangeSettings={canChangePresentSettings}
                onSetting={setPresentSetting}
                onDownload={(format) => void downloadSlides(format)}
                remote={
                  local || phone
                    ? undefined
                    : {
                        link: remoteLinkFor(window.location.href, remoteToken),
                        connected: remoteControl.connected,
                      }
                }
                invite={
                  local
                    ? undefined
                    : {
                        link: presentationLinkFor(window.location.href),
                        followers,
                        boardId,
                        authToken,
                        theme: presenceTheme,
                        onCopyFailed: () => showToast(t('notices.linkCopyFailed')),
                      }
                }
                container={editorRoot}
              />
            )}
            {/* The speaker notes, for whoever is presenting, on their own
                screen; in the presenter view instead, while that is up. */}
            {presenting && watchingSince === null && !viewShown && presentation.notesShown && (
              <PresentNotes
                notes={presentation.slide?.notes}
                dark={resolvedTheme === 'dark'}
                onClose={presentation.toggleNotes}
              />
            )}
            {viewShown && (
              <PresenterView
                presentation={presentation}
                slides={slides}
                shapes={shownShapes}
                images={boardPictures.cache}
                dark={resolvedTheme === 'dark'}
                background={canvasBackgroundFor(resolvedTheme === 'dark' ? 'dark' : 'light')}
                startedAt={presentStartedAt.current}
                width={viewWidth}
                onClose={togglePresenterView}
              />
            )}
            {phoneRemoteToken && (
              <PhoneRemote
                slides={slides}
                shapes={shownShapes}
                presenter={presenter}
                canSign={canSignRemote()}
                onPress={sendRemote}
                onClose={closeRemote}
              />
            )}
            {presenter && !presenting && !phoneRemoteToken && (
              <PresenterPrompt
                name={presenterName}
                folded={declinedSince === presenter.startedAt}
                onJoin={joinPresentation}
                onDismiss={() => setDeclinedSince(presenter.startedAt)}
              />
            )}

            {/* The flow, over the board and under the cursors, while one plays. */}
            {flowOn && (
              <FlowLayer
                waveFor={flow.waveFor}
                arrows={flow.arrows}
                shapesById={flow.shapesById}
                clockRef={flow.clockRef}
                playing={flow.playing}
                speed={flow.speed}
                hovered={flow.dragging ? null : flow.hovered}
                onStage={flow.playhead.set}
                redraw={flow.redraw}
                load={loadRunning ? loadTest.store : null}
                camera={camera}
                width={width}
                height={height}
                darkMode={resolvedTheme === 'dark'}
                accent={selectionColorFor(accent)}
                ground={canvasBackgroundFor(presenceTheme)}
              />
            )}

            {/* The numbers under each box while a load test runs. */}
            {loadRunning && (
              <LoadBadges
                store={loadTest.store}
                shapesById={flow.shapesById}
                camera={camera}
                board={screen}
                onOpen={(shapeId) => flow.openPanel({ kind: 'box', shapeId })}
              />
            )}

            {/* Collaborator cursors. A sibling of CanvasStack, never inside it —
          .canvas-stack carries the dark-mode inversion filter, which would
          flip every peer colour. */}
            {!presenting && (
              <CursorLayer
                peersRef={peersRef}
                subscribe={subscribe}
                camera={camera}
                screen={screen}
                theme={presenceTheme}
              />
            )}
            {/* Following a presentation, the presenter's pointer alone, if the
                board is set to show it. */}
            {presenting && watched && presentSettings.cursor && (
              <CursorLayer
                peersRef={peersRef}
                subscribe={subscribe}
                camera={camera}
                screen={screen}
                theme={presenceTheme}
                only={(peer) =>
                  peer.user.id === watched.userId &&
                  peer.presenting?.startedAt === watched.startedAt
                }
              />
            )}

            {followedPeer && (
              <FollowingChip
                name={followedPeer.name}
                userId={followedPeer.userId}
                color={followedPeer.color}
                theme={presenceTheme}
                onStop={follow.stop}
              />
            )}

            {/* The way out of pen mode, top left while it is on. */}
            {!chromeHidden && penModeOn && (
              <ExitPenModeButton onExit={exitPenMode} belowTopRow={phone || search.open} />
            )}

            {/* The way back to what is drawn, top centre while all of it is
                off screen. */}
            {/* Not while the find bar holds the top centre: finding is a way
                back to the drawing too. */}
            {!chromeHidden && backToContent.shown && !search.open && (
              <BackToContentButton
                onSelect={handleBackToContent}
                belowTopRow={phone || width < BACK_TO_CONTENT_TOP_ROW_WIDTH}
                belowFlow={flowOn}
                top={flowOn && flowPlace ? flowPlace.bottom + FLOW_GAP : undefined}
              />
            )}

            {/* Before the chrome it points at, which paints over it where
                the two meet on a small screen. */}
            {showWelcome && (
              <WelcomeScreen
                phone={phone}
                local={local}
                signedIn={signedIn}
                onOpen={openBoardFile}
                onHelp={handleShowHelp}
                onLiveCollaboration={showShare}
                onAskAi={local ? undefined : toggleDiagrams}
                onSignUp={local && !signedIn ? () => leaveForAccount('signUp') : undefined}
                onYourBoards={local && signedIn ? () => leaveForAccount('yourBoards') : undefined}
              />
            )}

            {stepBadges.length > 0 && <StepBadges badges={stepBadges} camera={camera} />}

            {/* The board's slides, down the right-hand side. Put away while a
                flow plays, which has the board to itself. Ahead of the top
                row, so the bar's tooltips hang over the panel, not under it. */}
            {slidesShown && (
              <SlidesPanel
                slides={slides}
                shapes={shownShapes}
                images={boardPictures.cache}
                dark={resolvedTheme === 'dark'}
                background={canvasBackgroundFor(resolvedTheme === 'dark' ? 'dark' : 'light')}
                activeId={activeSlideId}
                canEdit={!readOnly}
                lockedIds={lockedIds}
                onGo={goToSlide}
                onAdd={addSlide}
                onAddLayout={addSlideLayout}
                onTemplates={showSlideTemplates}
                onRename={renameSlide}
                onMove={moveSlide}
                onNotes={setSlideNotes}
                onStart={startPresentation}
                onClose={closeSlides}
                tab={slidesTab}
                onTab={setSlidesTab}
                animations={
                  <AnimationsTab
                    slide={slides.find((slide) => slide.id === activeSlideId) ?? null}
                    entrances={activeEntrances}
                    targets={animationTargets}
                    selectedIds={selectedIds}
                    canEdit={!readOnly}
                    onEffect={setEntrance}
                    onMove={moveEntrance}
                    onSelect={selectOnBoard}
                    onPreview={previewSlide}
                  />
                }
                container={editorRoot}
              />
            )}

            {/* Top-right chrome shares one axis; the dock places them so neither
          child has to know the other's width.

          With the chrome away this corner is the one thing left on screen: the
          way out stands exactly where the share button stands the rest of the
          time. ⌘F still has to land somewhere: the find bar, top centre, comes
          down for as long as it is in use and leaves on Escape like the rest. */}
            <FindBar search={search} phone={phone} />
            <div className="cf-top-right-dock">
              {/* Under the buttons, out of their row: the dock is laid out
                  the same with or without it. */}
              {showWelcome && !phone && !sidePanelShown && <WelcomeTopHint />}
              {/* Comments, search, play, slides and Ask AI share one bar, the
                  bottom dock's build with its tooltip hanging below, and as
                  tall as the share button beside it: 3px round its 28px
                  buttons. */}
              {!chromeHidden && (
                <GlassDock
                  aria-label={t('board.actions')}
                  tooltipSide="below"
                  className="cf-top-actions py-[3px]"
                >
                  {/* The menus' highlight, gliding from button to button. */}
                  <MenuGlide follow="pointer" />
                  {!chromeHidden && !local && (
                    <GlassDockItem id="comments" label={t('comments.title')}>
                      <CommentsMenu
                        threads={comments.threads}
                        photos={commentPhotos}
                        theme={presenceTheme}
                        openThreadId={commenting.openThreadId}
                        onSelect={showCommentThread}
                        container={editorRoot}
                      />
                    </GlassDockItem>
                  )}
                  <GlassDockItem id="search" label={t('menu.findOnCanvas')}>
                    <FindButton search={search} />
                  </GlassDockItem>
                  {!chromeHidden && (
                    <GlassDockItem id="flow" label={flowOn ? t('flow.stopFlow') : t('flow.button')}>
                      <FlowButton playing={flowOn} onToggle={flowOn ? flow.exit : flow.enter} />
                    </GlassDockItem>
                  )}
                  <GlassDockItem id="slides" label={t('slides.title')}>
                    <SlidesButton open={slidesShown} onToggle={toggleSlides} />
                  </GlassDockItem>
                  {!chromeHidden && !readOnly && (
                    <GlassDockItem id="diagrams" label={t('diagrams.button')}>
                      <DiagramsButton
                        open={diagramsOpen && !diagramsMinimized}
                        onToggle={toggleDiagrams}
                        onWarm={accountHere ? diagrams.warmUsage : undefined}
                      />
                    </GlassDockItem>
                  )}
                </GlassDock>
              )}
              {chromeHidden ? (
                !presenting && (
                  <ExitModeButton mode={viewMode ? 'view' : 'focus'} onExit={exitMode} />
                )
              ) : (
                <>
                  {local && <LocalAccountButton signedIn={signedIn} />}
                  <PeerList
                    // Nobody else can be on the local board, and its one
                    // person has no account to show a face for.
                    roster={local ? [] : roster}
                    // Two faces on a phone's narrow top bar, four on a
                    // desktop; past that, the rest are counted.
                    maxVisible={phone ? 2 : 4}
                    boardId={boardId}
                    authToken={authToken}
                    theme={presenceTheme}
                    following={follow.following}
                    onFollow={follow.follow}
                    onStopFollowing={follow.stop}
                    onShare={showShare}
                    // Until the account is known, the last answer stands.
                    sessionLive={!local && shareLive && (user === null || runsSharing)}
                    readOnly={readOnly}
                    archived={
                      !local && user?.archived
                        ? { canUnarchive: runsSharing, onUnarchive: unarchiveOpenBoard }
                        : null
                    }
                    portalContainer={editorRoot}
                  />
                </>
              )}
            </div>

            {/* At the top of the board, centred, where the way back to the
                drawing stands — which steps down below it while both are up. */}
            {flowOn && (
              <FlowControls
                belowTopRow={phone || search.open}
                onPlace={setFlowPlace}
                // With the chrome away the button that stops it is too.
                onStop={chromeHidden ? flow.exit : undefined}
                playing={flow.playing}
                speed={flow.speed}
                waveFor={flow.waveFor}
                playhead={flow.playhead}
                onTogglePlaying={flow.togglePlaying}
                onSpeed={flow.setSpeed}
                onRepairAll={flow.repairAll}
                faultedBoxes={loadRunning ? loadTest.faulted.size : 0}
                hasDecisions={flow.graph.decisions.size > 0}
                onStepBy={flow.stepBy}
                stepsOpen={flow.stepsOpen}
                onToggleSteps={flow.toggleSteps}
                loadTest={flow.loadTest}
                onToggleLoadTest={flow.toggleLoadTest}
                compact={phone}
              >
                {loadRunning && (
                  <LoadBar
                    store={loadTest.store}
                    shapesById={flow.shapesById}
                    traffic={flow.traffic}
                    onTraffic={flow.setTraffic}
                    onToggleSpike={loadTest.toggleSpike}
                    findings={loadTest.findings}
                    checksOpen={flow.panel?.kind === 'checks'}
                    onToggleChecks={() =>
                      flow.openPanel(flow.panel?.kind === 'checks' ? null : { kind: 'checks' })
                    }
                    resultsOpen={flow.panel?.kind === 'results'}
                    onToggleResults={() =>
                      flow.openPanel(flow.panel?.kind === 'results' ? null : { kind: 'results' })
                    }
                    scenariosOpen={flow.panel?.kind === 'scenarios'}
                    onToggleScenarios={() =>
                      flow.openPanel(
                        flow.panel?.kind === 'scenarios' ? null : { kind: 'scenarios' },
                      )
                    }
                  />
                )}
              </FlowControls>
            )}
            {flowOn && flow.stepsOpen && (
              <FlowSteps
                graph={flow.graph}
                waveFor={flow.waveFor}
                kept={flow.kept}
                arrows={flow.arrows}
                shapesById={flow.shapesById}
                playhead={flow.playhead}
                onGoTo={flow.goToStep}
                onNextAnswer={flow.nextAnswer}
                belowTopRow={phone || width < BACK_TO_CONTENT_TOP_ROW_WIDTH}
                place={flowPlace}
                boardWidth={width}
                phone={phone}
              />
            )}
            {loadRunning && flow.panel?.kind === 'checks' && (
              <FlowChecks
                findings={loadTest.findings}
                shapesById={flow.shapesById}
                onOpen={(shapeId) => flow.openPanel({ kind: 'box', shapeId })}
                belowTopRow={phone || width < BACK_TO_CONTENT_TOP_ROW_WIDTH}
                place={flowPlace}
                boardWidth={width}
                phone={phone}
              />
            )}
            {loadRunning && flow.panel?.kind === 'results' && (
              <FlowResults
                designed={loadTest.designed}
                tried={loadTest.tried}
                store={loadTest.store}
                history={loadTest.history}
                traffic={flow.traffic}
                scenario={scenarioRunning}
                shapesById={flow.shapesById}
                onOpen={(shapeId) => flow.openPanel({ kind: 'box', shapeId })}
                onCopy={copyFlowResults}
                explain={explain}
                canEdit={!readOnly}
                belowTopRow={phone || width < BACK_TO_CONTENT_TOP_ROW_WIDTH}
                place={flowPlace}
                boardWidth={width}
                phone={phone}
              />
            )}
            {loadRunning && flow.panel?.kind === 'scenarios' && (
              <FlowScenarios
                scenarios={scenarios}
                shapesById={flow.shapesById}
                graph={flow.graph}
                belowTopRow={phone || width < BACK_TO_CONTENT_TOP_ROW_WIDTH}
                place={flowPlace}
                boardWidth={width}
                phone={phone}
              />
            )}
            {loadRunning && flow.panel?.kind === 'box' && (
              <FlowBoxPanel
                shapeId={flow.panel.shapeId}
                shapesById={flow.shapesById}
                model={loadTest.model}
                store={loadTest.store}
                canEdit={!readOnly}
                onChange={(shapeId, change) => flowSettings.set(shapeId, change)}
                onReset={(shapeId) => flowSettings.reset(shapeId)}
                faults={flow.faults}
                onToggleFault={flow.toggleFault}
                onClose={() => flow.openPanel(null)}
                belowTopRow={phone || width < BACK_TO_CONTENT_TOP_ROW_WIDTH}
                place={flowPlace}
                boardWidth={width}
                phone={phone}
              />
            )}

            {!chromeHidden && libraryEnabled && phone && phoneLibraryOpen && (
              <PhoneLibrarySheet
                library={library}
                theme={presenceTheme}
                selectedCount={selectedIds.length}
                canPlace={!readOnly}
                onAdd={handleAddToLibrary}
                onPlace={placeFromPhoneLibrary}
                onNotify={showToast}
                onClose={() => setPhoneLibraryOpen(false)}
                container={editorRoot}
              />
            )}
            {!chromeHidden && canDiagram && !local && diagramsOpen && phone && (
              <Suspense fallback={null}>
                <PhoneDiagramSheet
                  panel={diagrams}
                  theme={presenceTheme}
                  canDraw={accountHere}
                  onInsert={insertDiagram}
                  onSignIn={signInForDiagrams}
                  onUpgrade={showPlans}
                  onClose={closeDiagrams}
                  minimized={diagramsMinimized}
                  onMinimize={minimizeDiagrams}
                  onRestore={restoreDiagrams}
                  boardShapeIds={boardShapeIds}
                  onShowOnBoard={showDiagramOnBoard}
                  onReplace={(entry, previous) => void replaceDiagram(entry, previous)}
                  drawStyle={diagramStyle}
                  container={editorRoot}
                />
              </Suspense>
            )}
            {!chromeHidden && canDiagram && !local && diagramsOpen && !phone && (
              <Suspense fallback={null}>
                <DiagramPanel
                  panel={diagrams}
                  theme={presenceTheme}
                  canDraw={accountHere}
                  onInsert={insertDiagram}
                  onSignIn={signInForDiagrams}
                  onUpgrade={showPlans}
                  onClose={closeDiagrams}
                  minimized={diagramsMinimized}
                  onMinimize={minimizeDiagrams}
                  onRestore={restoreDiagrams}
                  profile={
                    chromeUser ? { name: chromeUser.name, avatarUrl: chromeUser.avatarUrl } : null
                  }
                  boardShapeIds={boardShapeIds}
                  onShowOnBoard={showDiagramOnBoard}
                  onReplace={(entry, previous) => void replaceDiagram(entry, previous)}
                  drawStyle={diagramStyle}
                />
              </Suspense>
            )}

            {/* Opens the sidebar on a phone, where it is a sheet over the board.
                Wider, the button left in the corner while the sidebar is
                closed shows it on a rest and pins it on a click; while it is
                open, its own button before the workspace puts it away. Both
                go with the rest of the chrome once it is away. */}
            {!chromeHidden && (
              <SidebarTrigger
                icon={phone ? <Menu aria-hidden="true" /> : undefined}
                className={cn(
                  'absolute z-(--zIndex-layerUI) md:hidden',
                  phone ? 'cf-phone-menu-button' : 'top-4 left-4',
                )}
              />
            )}
            {!chromeHidden && !phone && (
              <SidebarCornerButton className="cf-sidebar-opener absolute top-4 left-4 z-(--zIndex-layerUI) max-md:hidden" />
            )}

            {/* The dock goes with the rest of the chrome. The tools themselves
                do not — every one keeps its key, see useKeyboardShortcuts. */}
            {!chromeHidden && !phone && (
              <div className="cf-bottom-dock" ref={measureDock}>
                {/* Over the bar, out of its flow: the dock stays where it is
                    with or without them. */}
                {/* Space plays and pauses a flow, so the tip is wrong while one plays. */}
                {showPanningHint && !flowOn && <PanningHint theme={presenceTheme} />}
                {showBranchHint && <BranchHint theme={presenceTheme} />}
                {showWelcome && <WelcomeToolbarHint />}
                {/* Above the bar, and not for viewers: they govern what a tool
                    draws and what happens after, and a viewer's never draw. */}
                {!readOnly && (
                  <div className="flex self-end empty:hidden">
                    <RandomColorsButton
                      activeTool={activeTool}
                      on={preferences.values.randomColors}
                      onToggle={toggleRandomColors}
                    />
                    <ToolLockButton
                      activeTool={activeTool}
                      locked={preferences.values.toolLock}
                      onToggle={toggleToolLock}
                    />
                  </div>
                )}
                <GlassDock aria-label={t('toolbar.editingTools')}>
                  <Toolbar
                    activeTool={activeTool}
                    onToolChange={handleToolChange}
                    geo={itemStyle.geo}
                    onPickGeo={handlePickGeo}
                    tableTool={tableTool}
                    insertTool={insertTool}
                    readOnly={readOnly}
                    portalContainer={editorRoot}
                  />
                </GlassDock>
              </div>
            )}

            {!chromeHidden && phone && typingOnPhone && (
              <div
                className="cf-phone-done"
                style={
                  keyboardTopEdge === null
                    ? undefined
                    : // The editor fills the page from its top, so page and editor
                      // pixels agree.
                      { top: keyboardTopEdge - 52 }
                }
              >
                <PhoneDoneButton />
              </div>
            )}

            {!chromeHidden && phone && !typingOnPhone && (
              <div className="cf-bottom-dock cf-bottom-dock--phone" ref={measurePhoneDock}>
                {!readOnly && (
                  <PhoneToolTray
                    activeTool={activeTool}
                    onToolChange={handleToolChange}
                    geo={itemStyle.geo}
                    onPickGeo={handlePickGeo}
                    portalContainer={editorRoot}
                  />
                )}
                <PhoneActionRow
                  zoom={camera.zoom}
                  onZoomIn={handleZoomIn}
                  onZoomOut={handleZoomOut}
                  onResetZoom={handleZoomTo100}
                  onZoomToFit={handleZoomToFit}
                  // With the floating style bar chosen, the bar over the
                  // selection holds the style instead, as on a desktop.
                  stylePanel={
                    showProperties && !preferences.values.floatingStyleBar
                      ? { open: phoneStyleOpen, onToggle: togglePhoneStyle }
                      : undefined
                  }
                  editing={
                    readOnly
                      ? undefined
                      : {
                          activeTool,
                          toolLocked: preferences.values.toolLock,
                          onToggleToolLock: toggleToolLock,
                          canUndo,
                          canRedo,
                          onUndo: handleUndo,
                          onRedo: handleRedo,
                          canDuplicate: selectedIds.length > 0,
                          canDelete: editableIds.length > 0,
                          onDuplicate: handleDuplicate,
                          onDelete: handleDelete,
                        }
                  }
                  container={editorRoot}
                />
                <div className="flex">
                  <GlassDock aria-label={t('toolbar.editingTools')} className="w-full">
                    <Toolbar
                      activeTool={activeTool}
                      onToolChange={handleToolChange}
                      geo={itemStyle.geo}
                      onPickGeo={handlePickGeo}
                      tableTool={tableTool}
                      insertTool={insertTool}
                      readOnly={readOnly}
                      portalContainer={editorRoot}
                      phoneFitWidth={width - 16}
                    />
                  </GlassDock>
                </div>
              </div>
            )}

            {/* Two ways to set out the same controls, chosen in preferences: a
                panel docked at the right edge, or a bar floating over the
                selection that steps aside while the selection is dragged. */}
            {showProperties &&
              (phone && !preferences.values.floatingStyleBar ? (
                phoneStyleOpen && <PropertiesPanel {...styleSurfaceProps} />
              ) : preferences.values.floatingStyleBar ? (
                <StyleHalo
                  {...styleSurfaceProps}
                  anchor={selectionOnBoard}
                  board={screen}
                  hidden={isReachingGesture}
                  onPlace={setHaloRect}
                  // On a phone the actions row stands on the toolbar too.
                  dockClearance={phone && phoneDockHeight ? phoneDockHeight + 24 : undefined}
                  pinned={haloPin}
                  onPin={setHaloPin}
                />
              ) : (
                <PropertiesPanel {...styleSurfaceProps} />
              ))}

            {/* The selected shape's link, or the field to add one, by the
                selection and clear of the floating style bar. A viewer sees
                the link without the controls that change it. */}
            {showLinkBox && linkShape && selectionOnBoard && (
              <LinkBox
                key={linkShape.id}
                link={linkShape.link ?? null}
                editing={linkEditing}
                // A locked shape's link can be opened and copied, not changed.
                readOnly={readOnly || lockedIds.has(linkShape.id)}
                anchor={selectionOnBoard}
                board={screen}
                avoid={haloRect}
                inputRef={linkInputRef}
                onEdit={handleEditLink}
                onSave={(link) => handleSaveLink(linkShape.id, link)}
                onCancel={handleCancelLink}
                onFollow={handleFollowLink}
              />
            )}

            {/* Over a locked shape someone has just clicked: why nothing was
                picked, and the way back in. */}
            {padlock && (
              <LockPadlock
                anchor={padlock.anchor}
                board={screen}
                onUnlock={handleUnlockFromPadlock}
              />
            )}

            {/* The numbers behind the board, as a strip in the bottom-left
                corner — the one stretch of that edge the dock and the zoom
                panel leave free. Away with the rest of the chrome in focus
                and view mode. A viewer may read them. */}
            {/* The same corner holds the product's mark whenever the strip
                isn't there. */}
            {preferences.values.canvasStats && !chromeHidden && (
              <StatsPanel
                shapes={shownShapes}
                selectedShapes={selectedShapes}
                // A locked selection can be read here, not changed.
                readOnly={readOnly || selectionLocked}
                onEdit={handleStatsEdit}
                onEditEnd={handleStatsEditEnd}
                onClose={toggleCanvasStats}
              />
            )}

            {frameNameEditor && (
              <FrameNameEditor
                key={frameNameEditor.frame.id}
                position={frameNameEditor.position}
                height={frameNameEditor.height}
                fontSize={frameNameEditor.fontSize}
                fontFamily={FRAME_LABEL_FONT_FAMILY}
                placeholder={DEFAULT_FRAME_NAME}
                initialName={frameNameEditor.frame.name}
                onCommit={handleCommitFrameName}
                onCancel={handleCancelFrameName}
              />
            )}

            {editingNote && noteEditor && (
              <NoteEditor
                key={textEditingKeyRef.current}
                {...noteEditor}
                fontFamily={editingNote.fontFamily}
                // As stored, not themed: the words sit on pale paper on
                // either board, as the note draws them.
                color={editingNote.strokeColor}
                textAlign={editingNote.textAlign}
                initialText={editingNote.text}
                onChange={setLiveText}
                onCommit={handleCommitText}
                onNext={handleNoteNext}
              />
            )}

            {editingCode && codeEditorBox && (
              <CodeEditor
                key={textEditingKeyRef.current}
                {...codeEditorBox}
                turn={textEditorTurn}
                initialText={editingCode.text}
                onChange={setLiveText}
                onCommit={handleCommitText}
              />
            )}

            {/* Not for a shape that has not reached the board yet: a note
                just put down is opened in the same breath it is added. */}
            {textEditorScreenPosition &&
              !editingNote &&
              !editingCode &&
              (!editingTextShapeId || editingTextShape) && (
                <TextEditor
                  key={textEditingKeyRef.current}
                  position={textEditorScreenPosition}
                  align={editingArrow || editingTopic ? 'center' : 'left'}
                  wrap={textEditorWrap}
                  // A caption and a topic are a few words, never a list, and a
                  // dash in a quote is only a dash.
                  lists={
                    editingArrow || editingTopic || editingText?.block
                      ? undefined
                      : { textAlign: editingText?.textAlign ?? itemStyle.textAlign }
                  }
                  turn={textEditorTurn}
                  fontSize={textEditorFontSize}
                  fontFamily={textEditorFontFamily}
                  color={textEditorColor}
                  initialText={editingTextInitialValue}
                  onCommit={handleCommitText}
                  onCancel={handleCancelText}
                  onChange={setLiveText}
                  onEnter={editingTopic ? handleTopicEnter : undefined}
                  onTab={editingTopic ? handleTopicTab : undefined}
                  // A map is named as it is grown, and Escape is how the
                  // growing stops: it keeps the last name typed.
                  // So does a quote, which was put down before it was written.
                  commitOnEscape={Boolean(editingTopic || editingText?.block)}
                  italic={editingText?.block?.type === 'quote'}
                />
              )}

            {!chromeHidden && !phone && (
              <ZoomPanel
                zoom={camera.zoom}
                layout={zoomLayout}
                onZoomToFit={handleZoomToFit}
                syncStatus={syncStatus}
                onZoomIn={handleZoomIn}
                onZoomOut={handleZoomOut}
                onResetZoom={handleZoomTo100}
                history={
                  readOnly
                    ? undefined
                    : { canUndo, canRedo, onUndo: handleUndo, onRedo: handleRedo }
                }
              />
            )}

            {!chromeHidden && !sidePanelShown && <CornerMark canvasWidth={width} />}

            {/* The board's earlier versions, and the one being looked at over
                the board and its chrome. */}
            {historyShown && viewedVersion && (
              <VersionPreview
                boardId={boardId}
                version={viewedVersion}
                token={authToken}
                theme={resolvedTheme}
                background={canvasBackgroundFor(resolvedTheme === 'dark' ? 'dark' : 'light')}
                insetRight={phone ? 0 : slidesCover.right}
                onBack={phone ? closeHistory : leaveVersion}
                onShowList={phone ? leaveVersion : undefined}
                // An archived board, or one a viewer has open, is only looked at.
                onRestore={user?.readOnly === false ? restoreVersion : undefined}
                onName={user?.readOnly === false ? setNamingVersion : undefined}
                onCopy={setCopyingVersion}
                paused={namingVersion !== null || copyingVersion !== null}
                connected={syncStatus === 'connected'}
                phone={phone}
              />
            )}
            {historyShown && !phone && (
              <VersionHistoryPanel
                versions={versions}
                viewedId={viewedVersion?.id ?? null}
                onView={setViewedVersion}
                onCurrent={leaveVersion}
                onSave={user?.readOnly === false ? saveCurrentVersion : undefined}
                onName={user?.readOnly === false ? setNamingVersion : undefined}
                onRemoveName={removeVersionName}
                onCopy={setCopyingVersion}
                onUpgrade={managesBoardWorkspace ? upgradeFromHistory : undefined}
                onClose={closeHistory}
                dark={resolvedTheme === 'dark'}
                container={editorRoot}
              />
            )}
            {historyShown && phone && !viewedVersion && namingVersion === null && (
              <PhoneVersionHistory
                versions={versions}
                onView={setViewedVersion}
                onSave={user?.readOnly === false ? saveCurrentVersion : undefined}
                onUpgrade={managesBoardWorkspace ? upgradeFromHistory : undefined}
                onClose={closeHistory}
                theme={presenceTheme}
                container={editorRoot}
              />
            )}
            {historyShown && namingVersion !== null && (
              <NameVersion
                target={namingVersion}
                boardId={boardId}
                connected={syncStatus === 'connected'}
                phone={phone}
                theme={presenceTheme}
                container={editorRoot}
                onDone={versionNamed}
                onClose={stopNaming}
              />
            )}
            {historyShown && copyingVersion !== null && (
              <CopyVersion
                version={copyingVersion}
                boardId={boardId}
                boardTitle={boardTitle}
                phone={phone}
                theme={presenceTheme}
                container={editorRoot}
                onDone={versionCopied}
                onClose={stopCopying}
              />
            )}

            {/* Just above the zoom panel, or in its corner while it is away. */}
            <Toast toast={toast.toast} />
            {phone && <PhoneBanner banner={phoneBanner} onDone={clearPhoneBanner} />}

            <ShortcutsModal open={helpOpen} onClose={handleCloseHelp} theme={presenceTheme} />

            <ShareDialog
              open={shareOpen}
              onClose={hideShare}
              boardId={boardId}
              boardName={boardTitle}
              userId={userId}
              presenceKey={presenceKey}
              authToken={authToken}
              theme={presenceTheme}
              viewerRole={user?.role ?? null}
              managesWorkspace={managesBoardWorkspace}
              ownerName={overview?.ownerName ?? null}
              ownerId={overview?.ownerId ?? null}
              roster={roster}
              onLiveChange={setShareLive}
            />

            <SignUpPrompt
              reason={signUpReason}
              signedIn={signedIn}
              theme={presenceTheme}
              onClose={hideSignUp}
            />

            <ConfirmDialog
              open={pendingReplace !== null}
              title={t('replace.title')}
              confirmLabel={t('replace.confirm')}
              destructive
              icon={<FileInput aria-hidden="true" />}
              theme={presenceTheme}
              onConfirm={confirmReplace}
              onClose={cancelReplace}
            >
              {rich(t('replace.body', { count: replaceShapeCount.current }), {
                file: <strong>{lastReplace.current?.fileName}</strong>,
                undo: <KeyCaps keys="mod+z" size="sm" />,
              })}
            </ConfirmDialog>

            <SlideTemplatesWindow
              open={templatesOpen !== false && !readOnly}
              startSaving={templatesOpen === 'save'}
              dark={resolvedTheme === 'dark'}
              background={canvasBackgroundFor(resolvedTheme === 'dark' ? 'dark' : 'light')}
              slides={slides}
              shapes={shownShapes}
              boardName={boardTitle}
              saved={savedTemplates}
              onUse={addSlideTemplate}
              onClose={hideSlideTemplates}
            />

            <ExportImageDialog
              open={exportOpen}
              onClose={hideExport}
              shapes={shownShapes}
              selectedShapes={selectedShapes}
              boardName={boardTitle}
              darkTheme={resolvedTheme === 'dark'}
              theme={presenceTheme}
              images={boardPictures.cache}
              resolveImageDataUrls={boardPictures.resolveDataUrls}
            />

            {/* On the settings dialog's surface rather than the editor's
                chrome: it stops the board to ask a question, which is the one
                other thing in the app that is not framing the canvas. */}
            <ConfirmDialog
              open={resetOpen}
              title={t('reset.title')}
              confirmLabel={t('reset.confirm')}
              // Nothing to discard on an empty board, so nothing dressed as
              // discarding — but the row is still live, and it still
              // recentres the view.
              destructive={resetShapeCount.current > 0}
              icon={<RotateCcw aria-hidden="true" />}
              theme={presenceTheme}
              onConfirm={confirmReset}
              onClose={hideReset}
            >
              {resetShapeCount.current === 0
                ? t('reset.emptyBody')
                : phone
                  ? // No keyboard to undo with: the banner after it offers Undo.
                    t('reset.bodyPhone', { count: resetShapeCount.current })
                  : rich(t('reset.body', { count: resetShapeCount.current }), {
                      undo: <KeyCaps keys="mod+z" size="sm" />,
                    })}
            </ConfirmDialog>

            <NoticeDialog
              notice={notice}
              theme={presenceTheme}
              onClose={dismissNotice}
              onLiveCollaboration={readOnly ? undefined : shareFromNotice}
            />

            <SignOutDialog
              open={signOutOpen}
              /* Held open while the navigation is in flight: Escape would
                 otherwise put the board back on screen for the moment before
                 the page goes, which reads as a sign-out that didn't take. */
              onOpenChange={(open) => {
                if (!signingOut) setSignOutOpen(open);
              }}
              name={chromeUser?.name ?? 'Account'}
              email={chromeUser?.email ?? null}
              isGuest={user?.isGuest ?? false}
              synced={syncStatus === 'connected'}
              busy={signingOut}
              onConfirm={() => {
                void handleSignOut();
              }}
              theme={presenceTheme}
            />

            {/* Mounted only while open: the fields inside hold unsaved edits,
                and closing the window is what discards them. Kept a moment
                longer on the way out, so it can sink away rather than vanish. */}
            <AnimatePresence>
              {settingsOpen && phone && (
                // A phone: Settings as a full-height sheet with pages.
                <PhoneSettings
                  key="phone-settings"
                  user={chromeUser}
                  token={authToken}
                  account={account}
                  avatar={avatar}
                  theme={presenceTheme}
                  themePreference={theme}
                  resolvedTheme={resolvedTheme}
                  onThemeChange={setTheme}
                  preferences={preferences}
                  userId={userId}
                  isGuest={user?.isGuest ?? false}
                  resumeDeletion={resumeDeletion}
                  initialSection={settingsSection}
                  deleteAccount={deleteAccount}
                  workspace={settingsWorkspace}
                  renameWorkspace={renameWorkspaceFromSettings}
                  deleteWorkspace={local ? undefined : boardSwitcher.deleteWorkspace}
                  upgradeWorkspace={upgradeFromSettings}
                  openBoard={exportOpenBoard}
                  analytics={usage.consent}
                  chooseAnalytics={usage.choose}
                  boardId={boardId}
                  onSignOut={local ? undefined : showSignOut}
                  onShowShortcuts={handleShowHelp}
                  onClose={hideSettings}
                  container={editorRoot}
                />
              )}
              {settingsOpen && !phone && (
                <SettingsDialog
                  key="settings"
                  user={chromeUser}
                  token={authToken}
                  account={account}
                  avatar={avatar}
                  theme={presenceTheme}
                  userId={userId}
                  isGuest={user?.isGuest ?? false}
                  resumeDeletion={resumeDeletion}
                  initialSection={settingsSection}
                  deleteAccount={deleteAccount}
                  workspace={settingsWorkspace}
                  renameWorkspace={renameWorkspaceFromSettings}
                  showWorkspace={boardSwitcher.browseWorkspace}
                  upgradeWorkspace={upgradeFromSettings}
                  openBoard={exportOpenBoard}
                  analytics={usage.consent}
                  chooseAnalytics={usage.choose}
                  onClose={hideSettings}
                />
              )}
            </AnimatePresence>

            <CommandPalette
              commands={commands}
              open={paletteOpen}
              onOpenChange={setPaletteOpen}
              portalContainer={editorRoot}
            />

            {/* Asks an account with no agreement on record to agree to the
                terms. Ahead of the access dialog, which paints over it: losing
                the board outranks being asked about the terms. */}
            <TermsNotice
              profile={account.profile}
              onAccept={account.acceptTerms}
              theme={presenceTheme}
            />
            {/* Last, so it paints over every other dialog. Losing the board
                outranks whatever was being confirmed when it happened. */}
            <AccessRevokedDialog
              open={accessRevoked}
              boardName={boardTitle}
              isGuest={user?.isGuest ?? false}
              theme={presenceTheme}
            />
            {/* Bottom right of the board, inside .cf-editor so it reads the
                same theme tokens as the rest of the chrome. */}
            <VerificationNotice
              profile={account.profile}
              token={authToken}
              onVerified={account.reload}
            />
            {/* Waits for the card above to be done with: it only asks an
                account whose address is confirmed. */}
            <AnalyticsNotice profile={account.profile} onAnswer={usage.choose} />
          </div>
        </SidebarInset>
      </SidebarProvider>
    </div>
  );
}

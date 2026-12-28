export { SlidesButton } from './SlidesButton';
export { SlidesPanel } from './SlidesPanel';
export { newSlideRect, placeTemplate, slideCamera, SLIDE_GAP, SLIDE_SIZE } from './slide-placement';
export { PresentBar } from './PresentBar';
export { PresentMask } from './PresentMask';
export { presentCamera, usePresentation, type Presentation } from './usePresentation';
export { AnimationsTab } from './AnimationsTab';
export { StepBadges } from './StepBadges';
export { useEntrancePreview } from './entrance';
export type { SlidesTab } from './SlidesPanel';
export { PresenterPrompt } from './PresenterPrompt';
export { usePresenter, presenterAmong, type Presenter } from './usePresenter';
export { PresentNotes } from './PresentNotes';
export { PresenterView, presenterViewWidth } from './PresenterView';
export { SlidePicture } from './SlidePicture';
export { usePresentSettings, type PresentSetting, type PresentSettings } from './present-settings';
export { type SlidesDownload } from './PresentSettingsMenu';
export { slidesToPdf, slidesToPptx } from './slide-export';
export {
  presentationLinkFor,
  isPresentationLink,
  withoutPresentationLink,
} from './presentation-link';
export { useFollowers, type Follower } from './useFollowers';
export {
  canSignRemote,
  newRemoteToken,
  readRemoteToken,
  remoteLinkFor,
  signRemote,
  useRemoteControl,
  type RemoteCommand,
} from './remote-control';
export { PhoneRemote } from './PhoneRemote';
export { SlideTemplatesWindow } from './SlideTemplatesWindow';
export type { SlideLayout } from './slide-layouts';
export { SLIDE_TEMPLATES, type SlideTemplate } from './templates';

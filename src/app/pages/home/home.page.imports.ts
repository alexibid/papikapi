import { RouterModule } from '@angular/router';
import {
  FocusStateDirective,
  HandDrawnDirective,
  IconButtonComponent,
  TactileDirective,
} from 'ibid-ui';
import { ChildBustComponent } from '@ui/atoms/child-bust/child-bust';
import { PictogramComponent } from '@ui/atoms/pictogram/pictogram';
import { StickerComponent } from '@ui/atoms/sticker/sticker';
import { ChildSwitcherComponent } from '@ui/molecules/child-switcher/child-switcher';
import { ProgressPipsComponent } from '@ui/molecules/progress-pips/progress-pips';
import { TaskCardComponent } from '@ui/molecules/task-card/task-card';
import { TrophyComponent } from '@ui/molecules/trophy/trophy';
import { AssemblyStageComponent } from '@ui/organisms/assembly-stage/assembly-stage';
import { ModelAlternativesModalComponent } from '@ui/organisms/model-alternatives-modal/model-alternatives-modal';
import { ModelCreationLoaderComponent } from '@ui/organisms/model-creation-loader/model-creation-loader';
import { ModelPickerModalComponent } from '@ui/organisms/model-picker-modal/model-picker-modal';
import { ModelPromptModalComponent } from '@ui/organisms/model-prompt-modal/model-prompt-modal';
import { ParentGateModalComponent } from '@ui/organisms/parent-gate-modal/parent-gate-modal';
import { SceneryComponent } from '@ui/organisms/scenery/scenery';
import { VoiceDiaryModalComponent } from '@ui/organisms/voice-diary-modal/voice-diary-modal';

export const HOME_PAGE_IMPORTS = [
  AssemblyStageComponent,
  ChildBustComponent,
  ChildSwitcherComponent,
  FocusStateDirective,
  HandDrawnDirective,
  IconButtonComponent,
  ModelAlternativesModalComponent,
  ModelCreationLoaderComponent,
  ModelPickerModalComponent,
  ModelPromptModalComponent,
  ParentGateModalComponent,
  PictogramComponent,
  VoiceDiaryModalComponent,
  StickerComponent,
  ProgressPipsComponent,
  RouterModule,
  SceneryComponent,
  TactileDirective,
  TaskCardComponent,
  TrophyComponent,
] as const;

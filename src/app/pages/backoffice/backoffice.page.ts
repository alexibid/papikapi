import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { Router, RouterModule } from '@angular/router';
import {
  BadgeComponent,
  ButtonComponent,
  CardComponent,
  HandDrawnDirective,
  IconButtonComponent,
  SegmentOption,
  SegmentedControlComponent,
  SliderComponent,
} from 'ibid-ui';
import { I18nService } from '@ibid/services';
import {
  DEMO_AGENDA,
  DEMO_CHILD,
  DEMO_GRADES,
  DEMO_ROUTINES,
  WEEKDAYS,
} from '@domain/data/backoffice-demo';
import { WeekdayId } from '@domain/models/backoffice';
import { RhythmStore } from '@application/services/rhythm-store';
import { RoutineProgressStore } from '@application/services/routine-progress-store';
import { ChildPointsStore } from '@application/services/child-points-store';
import { ClassroomStore } from '@application/services/classroom-store';
import { HouseholdStore } from '@application/services/household-store';
import { ProgressSyncService } from '@application/services/progress-sync.service';
import { CreditsService } from '@application/services/credits.service';
import { GdprConsentService } from '@application/services/gdpr-consent.service';
import { PRIVACY_POLICY_URL } from '@domain/models/gdpr-consent';
import { ProgressSyncStatus } from '@domain/models/progress-record';
import { gradeAverage } from '@domain/services/grade-average';
import { pointsPerPiece } from '@domain/services/pieces-built';
import { ChildBustComponent } from '@ui/atoms/child-bust/child-bust';
import { PictogramComponent } from '@ui/atoms/pictogram/pictogram';
import { StickerComponent } from '@ui/atoms/sticker/sticker';
import { ProgressPipsComponent } from '@ui/molecules/progress-pips/progress-pips';
import { AgendaItemComponent } from '@ui/molecules/agenda-item/agenda-item';
import { GradeTileComponent } from '@ui/molecules/grade-tile/grade-tile';

@Component({
  selector: 'papikapi-backoffice-page',
  standalone: true,
  imports: [
    AgendaItemComponent,
    BadgeComponent,
    ButtonComponent,
    CardComponent,
    ChildBustComponent,
    GradeTileComponent,
    HandDrawnDirective,
    IconButtonComponent,
    PictogramComponent,
    ProgressPipsComponent,
    RouterModule,
    SegmentedControlComponent,
    SliderComponent,
    StickerComponent,
  ],
  templateUrl: './backoffice.page.html',
  styleUrl: './backoffice.page.scss',
})
export class BackofficePage implements OnInit {
  protected readonly i18n = inject(I18nService);
  private readonly router = inject(Router);
  protected readonly child = DEMO_CHILD;
  protected readonly agenda = DEMO_AGENDA;
  protected readonly grades = DEMO_GRADES;
  protected readonly rhythm = inject(RhythmStore);
  protected readonly childPoints = inject(ChildPointsStore);
  protected readonly classroom = inject(ClassroomStore);
  protected readonly householdStore = inject(HouseholdStore);
  protected readonly progressSync = inject(ProgressSyncService);
  protected readonly credits = inject(CreditsService);
  protected readonly privacyPolicyUrl = PRIVACY_POLICY_URL;
  private readonly gdprConsent = inject(GdprConsentService);
  private readonly routineStore = inject(RoutineProgressStore);
  protected readonly tasks = this.routineStore.tasks;
  protected readonly doneCount = this.routineStore.doneCount;
  protected readonly pointsPerPiece = computed(() => pointsPerPiece(this.rhythm.rhythm()));
  protected readonly average = gradeAverage(DEMO_GRADES);
  protected readonly selectedDay = signal<WeekdayId>('tue');
  protected readonly activeChild = computed(
    () =>
      this.classroom.children().find((c) => c.id === this.classroom.activeChildId()) ??
      this.classroom.children()[0]
  );

  protected readonly dayOptions = computed<readonly SegmentOption[]>(() =>
    WEEKDAYS.map((day) => ({ value: day, label: this.i18n.translate(`boDay_${day}`) }))
  );

  protected readonly backpack = computed(
    () => DEMO_ROUTINES.find((routine) => routine.day === this.selectedDay())?.backpack ?? ''
  );

  protected readonly balanceLabel = computed(() => {
    const balance = this.credits.balance();
    if (balance === null) {
      return this.i18n.translate('creditsBalanceUnknown');
    }
    return this.i18n.translate('creditsBalanceValue').replace('{{count}}', String(balance));
  });

  ngOnInit(): void {
    void this.credits.refreshBalance();
  }

  protected setSpeed(speed: number): void {
    this.rhythm.setSpeed(speed);
  }

  protected selectDay(value: string): void {
    this.selectedDay.set(value as WeekdayId);
  }

  protected kindLabel(kind: string): string {
    return this.i18n.translate(`boKind_${kind}`);
  }

  protected readonly syncStatusText = computed(() => {
    const statusMap: Record<ProgressSyncStatus, string> = {
      idle: 'driveStatusIdle',
      syncing: 'driveStatusSyncing',
      synced: 'driveStatusSynced',
      offline: 'driveStatusOffline',
      corrupted: 'driveWarningCorrupted',
      deleted: 'driveWarningDeleted',
      error: 'driveStatusError',
    };
    return this.i18n.translate(statusMap[this.progressSync.status()]);
  });

  protected readonly pendingSyncText = computed(() =>
    this.i18n
      .translate('drivePendingChanges')
      .replace('{{count}}', String(this.progressSync.pendingCount()))
  );

  protected syncNow(): void {
    void this.progressSync.syncNow();
  }

  protected repairRemoteBackup(): void {
    void this.progressSync.keepLocalAndRepairRemote();
  }

  protected openInAppPrivacy(): void {
    void this.router.navigateByUrl('/privacy');
  }

  protected reviewGdprConsent(): void {
    this.gdprConsent.openPrompt();
  }

  protected goBack(): void {
    void this.router.navigate(['/']);
  }
}

import { Injectable, inject } from '@angular/core';
import { Actions, createEffect, ofType } from '@ngrx/effects';
import { from, of } from 'rxjs';
import { catchError, map, switchMap } from 'rxjs/operators';
import { DEFAULT_CHILD_ID } from '@application/config/child';
import { DiaryStore } from '@application/services/diary-store';
import { ProgressSyncService } from '@application/services/progress-sync.service';
import { totalPoints } from '@domain/services/growth-engine';
import { RxdbTreeRepository } from '@infrastructure/rxdb/rxdb-tree.repository';
import { PointsActions } from './points.actions';

@Injectable()
export class PointsEffects {
  private readonly actions$ = inject(Actions);
  private readonly treeRepo = inject(RxdbTreeRepository);
  private readonly diaryStore = inject(DiaryStore);
  private readonly progressSync = inject(ProgressSyncService);

  readonly syncFromRxdb$ = createEffect(() =>
    this.treeRepo.observeByChild(DEFAULT_CHILD_ID).pipe(
      map((tree) => {
        const rawPoints = totalPoints(tree.branches);
        return PointsActions.syncFromRxdb({ rawPoints });
      }),
      catchError((error) => {
        console.warn('[PointsEffects] Failed to observe RxDB tree state:', error);
        return of({ type: '[Child Points] RxDB Observe Error' });
      })
    )
  );

  readonly addPointsToDiary$ = createEffect(
    () =>
      this.actions$.pipe(
        ofType(PointsActions.addPointsToDiary),
        switchMap(({ points, domain }) =>
          from(this.diaryStore.addPoints(points, domain ?? 'comportamento')).pipe(
            catchError((err) => {
              console.warn('[PointsEffects] Failed to persist points to diary:', err);
              return of(undefined);
            })
          )
        )
      ),
    { dispatch: false }
  );

  readonly recordAwardedPoints$ = createEffect(
    () =>
      this.actions$.pipe(
        ofType(PointsActions.addPointsToDiary),
        switchMap(({ points, domain }) =>
          from(
            this.progressSync.recordEvent('points_awarded', points, {
              domain: domain ?? 'comportamento',
            })
          ).pipe(catchError(() => of(undefined)))
        )
      ),
    { dispatch: false }
  );

  readonly recordFigurePoints$ = createEffect(
    () =>
      this.actions$.pipe(
        ofType(PointsActions.addFigurePoints),
        switchMap(({ figureId, count }) =>
          from(
            this.progressSync.recordEvent('points_awarded', count ?? 1, { figureId })
          ).pipe(catchError(() => of(undefined)))
        )
      ),
    { dispatch: false }
  );

  readonly recordAllocatePoint$ = createEffect(
    () =>
      this.actions$.pipe(
        ofType(PointsActions.allocatePoint),
        switchMap(({ targetFigureId }) =>
          from(
            this.progressSync.recordEvent('points_allocated', 1, {
              figureId: targetFigureId ?? '',
            })
          ).pipe(catchError(() => of(undefined)))
        )
      ),
    { dispatch: false }
  );

  readonly recordReclaimPoint$ = createEffect(
    () =>
      this.actions$.pipe(
        ofType(PointsActions.reclaimPoint),
        switchMap(({ sourceFigureId }) =>
          from(
            this.progressSync.recordEvent('points_reclaimed', -1, {
              figureId: sourceFigureId ?? '',
            })
          ).pipe(catchError(() => of(undefined)))
        )
      ),
    { dispatch: false }
  );

  readonly recordFigureChoice$ = createEffect(
    () =>
      this.actions$.pipe(
        ofType(PointsActions.chooseFigure, PointsActions.selectFigure),
        switchMap(({ figureId }) =>
          from(
            this.progressSync.recordEvent('figure_chosen', 0, { figureId })
          ).pipe(catchError(() => of(undefined)))
        )
      ),
    { dispatch: false }
  );
}

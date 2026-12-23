import { ApplicationConfig, isDevMode, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideHttpClient, withFetch } from '@angular/common/http';
import { provideRouter, withInMemoryScrolling } from '@angular/router';
import { provideServiceWorker } from '@angular/service-worker';
import { routes } from './app.routes';
import { MockWorkoutTemplatesSource } from './core/services/mock-workout-templates.source';
import { WorkoutTemplatesSource } from './core/services/workout-templates.source';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes, withInMemoryScrolling({ anchorScrolling: 'enabled' })),
    provideHttpClient(withFetch()),
    provideServiceWorker('ngsw-worker.js', { enabled: !isDevMode(), registrationStrategy: 'registerWhenStable:30000' }),
    // Fonte do catálogo de treinos. Para integrar com uma API real no futuro, troque apenas
    // esta linha (ex.: `{ provide: WorkoutTemplatesSource, useClass: HttpWorkoutTemplatesSource }`).
    { provide: WorkoutTemplatesSource, useClass: MockWorkoutTemplatesSource }
  ]
};

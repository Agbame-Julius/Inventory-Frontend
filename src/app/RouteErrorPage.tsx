import { isRouteErrorResponse, Link, useRouteError } from 'react-router-dom';

/**
 * Shown when a page fails to render or load. After a new version is deployed,
 * an open tab can ask for a page file that no longer exists; reloading fetches
 * the new version, so that case gets its own message.
 */
export function RouteErrorPage() {
  const error = useRouteError();
  const newVersion = isChunkLoadError(error);
  const notFound = isRouteErrorResponse(error) && error.status === 404;

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-3 px-4 text-center">
      <h1 className="text-lg font-semibold text-foreground">
        {newVersion ? 'A new version of the app is available' : notFound ? 'Page not found' : 'Something went wrong'}
      </h1>
      <p className="max-w-sm text-sm text-muted-foreground">
        {newVersion
          ? 'Reload the page to continue. Nothing you saved is lost.'
          : 'Reload the page to try again. If it keeps happening, sign out and back in.'}
      </p>
      <div className="mt-2 flex gap-3">
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="min-h-11 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary-hover"
        >
          Reload
        </button>
        <Link to="/" reloadDocument className="flex min-h-11 items-center rounded-lg px-4 text-sm font-medium text-primary hover:underline">
          Go to the start page
        </Link>
      </div>
    </main>
  );
}

/** Browsers word a failed dynamic import differently. */
export function isChunkLoadError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error ?? '');
  return /dynamically imported module|Importing a module script failed|error loading dynamically imported module|Loading chunk/i.test(
    message,
  );
}

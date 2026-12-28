# Module 11 · Trace Image

Complete [sharing setup](sharing.md). No new schema or database permissions are needed.

Sign in as the designer and open Trace Image (More on mobile). Choose a single-frame PNG of up to 256 MiB and 60 million pixels. Select Trace image. The application processes the upload in memory without adding it to storage or history.

The result shows the design code, shop, trader number, method, time in India and tracking ID from the matching share. A different designer sees the same no-match response as for an unknown ID. A missing match can also mean an unreadable or altered image. Recompression and screenshots can destroy the mark. A copied ID can produce a misleading match. This is a record lookup and cannot establish who forwarded an image.

The authenticated POST /api/sharing/trace endpoint accepts raw image/png from APP_ORIGIN. Configure HTTPS, request size and concurrency limits at ingress. Allow memory for buffered uploads and decoding. Avoid logging bodies. Run npm run test:lsb, npm run test:marking and npm run test:sharing in backend with the isolated test configuration from the sharing guide and a running API.

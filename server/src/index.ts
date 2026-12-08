import app from './app.js';

const port = Number(process.env.PORT ?? 4318);
app.listen(port, () => console.log(`Snagly API on http://localhost:${port}`));

const { createApp } = require('./app');

const PORT = Number(process.env.PORT) || 3000;
const app = createApp();

app.listen(PORT, () => {
  console.log(`Medical Analysis Tracker prototype running at http://localhost:${PORT}`);
});

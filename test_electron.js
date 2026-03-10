const { app } = require('electron');
console.log('App object:', app);
if (app) {
    console.log('App version:', app.getVersion());
}
app.on('ready', () => {
    console.log('App is ready');
    process.exit(0);
});

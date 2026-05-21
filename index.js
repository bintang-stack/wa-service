const { Client, LocalAuth } = require('whatsapp-web.js');
const qrcodeTerminal = require('qrcode-terminal');
const express = require('express');

const app = express();
app.use(express.json());

let qrCode = null;
let isConnected = false;

const client = new Client({
    authStrategy: new LocalAuth({ dataPath: './sessions' }),
    puppeteer: {
        headless: true,
        args: ['--no-sandbox', '--disable-setuid-sandbox'],
    },
});

client.on('qr', (qr) => {
    console.log('QR Code tersedia!');
    qrcodeTerminal.generate(qr, { small: true }); // tampil di terminal
    qrCode = qr; // simpan raw string
    isConnected = false;
});

client.on('ready', () => {
    console.log('WA berhasil terkoneksi!');
    isConnected = true;
    qrCode = null;
});

client.on('disconnected', (reason) => {
    console.log('WA terputus:', reason);
    isConnected = false;
    qrCode = null;
    client.initialize();
});

client.initialize();

// API Routes
app.get('/status', (req, res) => {
    res.json({
        connected: isConnected,
        hasQR: qrCode !== null,
    });
});

app.get('/qr', (req, res) => {
    if (isConnected) {
        return res.json({ connected: true, qr: null });
    }
    if (!qrCode) {
        return res.json({
            connected: false,
            qr: null,
            message: 'QR belum tersedia, tunggu sebentar...',
        });
    }
    res.json({ connected: false, qr: qrCode });
});

app.post('/send', async (req, res) => {
    const { phone, message } = req.body;

    if (!isConnected) {
        return res
            .status(503)
            .json({ success: false, message: 'WA belum terkoneksi.' });
    }

    if (!phone || !message) {
        return res.status(400).json({
            success: false,
            message: 'Phone dan message wajib diisi.',
        });
    }

    try {
        const formattedPhone = phone.replace(/^0/, '62') + '@c.us';
        await client.sendMessage(formattedPhone, message);
        res.json({ success: true, message: 'Pesan berhasil dikirim.' });
    } catch (error) {
        console.error('Error kirim pesan:', error);
        res.status(500).json({ success: false, message: 'Gagal kirim pesan.' });
    }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`WA Service berjalan di port ${PORT}`);
});

app.post('/logout', async (req, res) => {
    try {
        await client.logout();
        isConnected = false;
        qrCode = null;
        res.json({ success: true, message: 'WA berhasil logout.' });
        // Reinitialize supaya QR muncul lagi
        setTimeout(() => {
            client.initialize();
        }, 1000);
    } catch (error) {
        res.status(500).json({ success: false, message: 'Gagal logout.' });
    }
});
client.on('disconnected', (reason) => {
    console.log('WA terputus:', reason);
    isConnected = false;
    qrCode = null;
    if (reason === 'LOGOUT') {
        console.log('WA berhasil logout!');
    } else {
        client.initialize(); // reconnect hanya kalau bukan logout
    }
});

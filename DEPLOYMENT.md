# Guía de Despliegue — Sistema Integral de Cotizaciones

Este proyecto está listo para desplegarse en cualquier servidor Linux/Windows (VPS, Cloud, Docker o Node.js) conectado a un dominio web con HTTPS.

## 1. Requisitos del Servidor
- **Node.js 22+** (incluye SQLite nativo `node:sqlite`, sin necesidad de instalar motores de base de datos externos)
- **Nginx** o **Caddy** como proxy inverso para apuntar tu dominio al puerto `3001` con certificado SSL (Let's Encrypt).

## 2. Instalación y Compilación
```bash
npm install
npm run build
```

## 3. Variables de Entorno
Copia `.env.example` a `.env` y configura una clave segura:
```env
PORT=3001
JWT_SECRET=tu-clave-secreta-larga-y-unica
DB_PATH=./data/sic.db
```

## 4. Ejecutar en Producción (con PM2)
```bash
npm install -g pm2
pm2 start dist-server/index.js --name "sic-web"
pm2 save
```

## 5. Ejemplo de Configuración Nginx para tu Dominio
```nginx
server {
    listen 80;
    server_name tudominio.com www.tudominio.com;

    location / {
        proxy_pass http://127.0.0.1:3001;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }
}
```
Luego activa HTTPS con:
```bash
sudo certbot --nginx -d tudominio.com -d www.tudominio.com
```

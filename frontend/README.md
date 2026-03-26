# Welcome to Nine-tendo Frontend!

## Getting Started

### Prerequisites

First, install pnpm by following the official installation guide: https://pnpm.io/installation

### Installation

Install the dependencies:

```bash
pnpm install
```

### Environment Configuration

Copy the example environment file and configure your variables:

```bash
cp .env.example .env
```

Edit `.env` to set your configuration:

```bash
# API Base URL for backend services
VITE_API_BASE_URL=http://localhost:4000
```

**Environment Variables:**

- `VITE_API_BASE_URL`: The base URL for your backend API
  - Development: `http://localhost:4000`
  - Production: `https://your-production-api.com`

### Development

Start the development server with HMR:

```bash
pnpm run dev
```

Your application will be available at `http://localhost:5173`.

## Building for Production

Create a production build:

```bash
pnpm run build
```

## Deployment

### Docker Deployment

To build and run using Docker:

```bash
# Build
docker build -t my-app .

# run with environment file
docker run -p 3000:3000 --env-file .env my-app
```

The containerized application can be deployed to any platform that supports Docker, including:

- AWS ECS
- Google Cloud Run
- Azure Container Apps
- Digital Ocean App Platform
- Fly.io
- Railway

### DIY Deployment

If you're familiar with deploying Node applications, the built-in app server is production-ready.

Make sure to deploy the output of `pnpm run build`

```
├── package.json
├── pnpm-lock.yaml
├── build/
│   ├── client/    # Static assets
│   └── server/    # Server-side code
```

## Styling

This template comes with [Tailwind CSS](https://tailwindcss.com/) already configured for a simple default starting experience. You can use whatever CSS framework you prefer.

---

Built with ❤️ using React Router.

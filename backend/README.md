# InfluxDB No-Code Backend

This is the backend for a no-code web interface for InfluxDB, designed to simplify querying and visualizing time series data without writing Flux code. It integrates with Grafana for enhanced visualization and supports custom tag hierarchies.

## Prerequisites

- **Docker** and **Docker Compose** installed

## Setup

1. **Clone the repository**.
2. **Choose your Compose profile and create `.env`**

   Pick the template that matches how much infrastructure you already manage. Each template sets `COMPOSE_PROFILES` so Docker Compose starts only the services you need.

   - `all-local` → runs InfluxDB, Grafana, MySQL, and the backend locally.
   - `remote-influx` → reuses a hosted InfluxDB while keeping Grafana and MySQL local.
   - `remote-influx-grafana` → connects to hosted InfluxDB and Grafana; only MySQL and the backend run locally.

   ```bash
   cp .env.example .env                        # all-local profile
   cp .env.example.remote-influx .env          # remote InfluxDB, local Grafana
   cp .env.example.remote-influx-grafana .env  # remote InfluxDB and Grafana
   ```

   After copying, set the remote connection details (`INFLUXDB_*`, `GRAFANA_*`, and secrets). 
   
   When you reuse a hosted InfluxDB (`remote-influx` or `remote-influx-grafana`), the local bootstrap container is not started, so the token values you provide are used as-is. 
   
   For the `remote-influx` profile you can leave `GRAFANA_API_KEY` blank so the local Grafana initializer generates one; for `remote-influx-grafana` you must supply the API key from your hosted Grafana. 
   
   If you point at a remote Grafana instance, ensure anonymous embedding is allowed by enabling `GF_SECURITY_ALLOW_EMBEDDING=true`, `GF_AUTH_ANONYMOUS_ENABLED=true`, and `GF_AUTH_ANONYMOUS_ORG_ROLE=Viewer` (or the equivalent controls in your managed UI).

3. **Start the stack**

   From the project root, run:
   ```bash
   docker compose up --build -d
   ```

   Compose reads `COMPOSE_PROFILES` from `.env` and only launches the services required for that profile. The backend container starts immediately with `npm run dev`, so make sure `.env` already contains `GRAFANA_API_KEY`. When you rely on the local Grafana initializer, it will append the key after it finishes; restart the backend once if you need to pick up the new value.

4. **Verify services**

   - Backend API → <http://localhost:4000> (all profiles)
   - Grafana UI → <http://localhost:3000> (`all-local`, `remote-influx`)—for hosted Grafana use the `GRAFANA_URL` you configured
   - InfluxDB UI → <http://localhost:8086> (`all-local` only)—for hosted InfluxDB open your provider’s URL

5. **Load sample data manually via InfluxDB Dashboard** *(all-local profile)*

   If you want to load sample data manually, you can use the InfluxDB dashboard:

   1. Open the InfluxDB UI at <http://localhost:8086> and log in with your credentials.
   2. Go to **Load Data** > **Buckets** and select your target bucket.
   3. Click **Add Data** > **Line Protocol**.
   4. Upload or paste your sample `.lp` files (e.g., `air-sensor-data.lp`, `latest-observations.lp`) from `data/samples/influx` directory.
   5. Click **Write Data** to import.

   This allows you to seed your database without using the automated seeder service.

6. **Stop the stack**

   You have 2 options:

   1. **Stop while keeping the data**
      ```bash
      docker compose down
      ```
   2. **Stop and delete data**
      ```bash
      docker compose down -v
      ```
      • `-v` cleans up the volume 


## API documentation:

Once the backend server is running, you can access the interactive API documentation at <http://localhost:4000/docs>.

This page is powered by Swagger UI and lets you explore and test the available endpoints directly in your browser.

## Reference:

- InfluxDB sample data: https://github.com/influxdata/influxdb2-sample-data

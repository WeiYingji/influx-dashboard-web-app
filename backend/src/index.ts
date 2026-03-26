import 'reflect-metadata';
import express from 'express';
import bodyParser from 'body-parser';
import cors from 'cors';
import dotenv from 'dotenv';
import { initDb } from './services/db.service';
import authRoutes from './routes/auth.routes';
import queryRoutes from './routes/query.routes';
import tagRoutes from './routes/tag.routes';
import folderRoutes from './routes/folder.routes'
import { authMiddleware } from './middlewares/auth.middleware';
import { registerSwagger } from "./swagger";
import { errorMiddleware } from './middlewares/error.middleware';


dotenv.config();

const app = express();

const port = process.env.PORT || 4000;

// CORS configuration
if (process.env.NODE_ENV === 'development') {
  app.use(cors({
    origin: '*'
  }));
}

app.use(bodyParser.json());
registerSwagger(app); // make Swagger enable
app.use('/auth', authRoutes);
// FIXME: it's a temporary solution to disable auth for query routes. 
// should add auth fields on api schema and enable auth later. 
// app.use('/query', authMiddleware, queryRoutes);
app.use('/query', queryRoutes);
app.use('/tags', authMiddleware, tagRoutes);
app.use('/folders', authMiddleware, folderRoutes);

app.get('/', (req, res) => {
  res.send('Influx No-Code Backend');
});


app.use(errorMiddleware);

async function bootstrap() {
  try {
    await initDb();

    app.listen(port, () => {
      console.log(`[Server] running on http://localhost:${port}`);
    });
  } catch (err) {
    console.error('[Server] Failed to start:', err);
    process.exit(1);
  }
}

bootstrap();

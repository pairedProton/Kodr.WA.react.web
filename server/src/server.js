import createApp from "./app.js";
import env from "./config/env.js";
import { Server } from "socket.io"
import logger from "./config/logger.js";
import http from "http"
import { connectDB } from "./database/mongodb.js";
import initSocket from "./socket/socket.js";

const app = createApp(); // calling the express app from app.js. before starting naything setup middleware and all.



const httpServer = http.createServer(app);
// we are usig socket.io (? cz now the coomication will be fast and 2 way unlike the express req,res manner, now the comminication will be in 2 way form) also httpServer give the possiblity to get and send message in single port


const io = new Server(httpServer, {
  cors: {
    origin: env.CORS_ORIGIN.split(",").map((origin)=> origin.trim()), // string[]
    methods: ["GET", "POST"],
    credentials: true
  }
});
// agar origin array m hai like [http://localhost:5173,  http://localhost:5174,  http://localhost:5175] 

//.split taki , k base p alag kre and trim taki space ko hatay ja ske

initSocket(io)

const startServer = () => {
    connectDB().then(()=>{
        httpServer.listen(env.PORT, ()=>{
            logger.info({ port: env.PORT }, "server running");
        })
    }).catch(err=>{
        logger.error({ error:err }, "error while running server")
    })
}

startServer();
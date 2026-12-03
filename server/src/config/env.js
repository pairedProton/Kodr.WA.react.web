import "dotenv/config"
import z from "zod";
import appConstant from "../constant/app.constant.js";

// schema
const envSchema = z.object({
   PORT: z.coerce.number().default(appConstant.PORT),
   MONGO_URL: z.string().default(appConstant.MONGO_URL),
   NODE_ENV: z.string().default(appConstant.NODE_ENV),
   LOGGER_LEVEL: z.string().default(appConstant.LOGGER_LEVEL),
   RATELIMIT_WINDOWMS: z.coerce.number().default(appConstant.RATELIMIT_WINDOWMS),
   RATELIMIT: z.coerce.number().default(appConstant.RATELIMIT),
   CORS_ORIGIN: z.string(),
   GOOGLE_CLIENT_ID: z.string(),
   GOOGLE_CLIENT_SECRET: z.string(),
   GOOGLE_CALLBACK_URL: z.string(),
   REFRESH_TOKEN_SECRET: z.string(),
   ACCESS_TOKEN_SECRET: z.string(),
   REDIRECT_URL: z.string(),
})


// envSchema is a fallback machanism that what i need to do in (i didnt get the value or i get a worng value) and zod is handlinggg these 2 cases normal fallback will only do the null case replacement but zod handling null and wrong value both



// checking
const parsed = envSchema.safeParse(process.env);

if(!parsed.success) {
    const ErrArray = parsed.error.message
    console.log(ErrArray)
}

export default parsed.data;

// on using env if you get any error then then you will get a more elaborate msg that exactly what ev not working w/o it you will get a broader error message but will take time to debug.
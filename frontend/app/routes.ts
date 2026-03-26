import {type RouteConfig, index, route} from "@react-router/dev/routes";

export default [
  index("routes/home.tsx"),
  route("add", "routes/add.tsx"),
  route("database", "routes/database.tsx"),
  route("analytics", "routes/analytics.tsx"),
  route("projects", "routes/projects.tsx"),
  route("help", "routes/help.tsx"),
  route("bookmarks", "routes/bookmarks.tsx"),
] satisfies RouteConfig;

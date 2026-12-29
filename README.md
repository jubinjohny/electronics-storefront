# Electronics Storefront

Compare three fictional phones and two laptops, view four illustrations per product, and try the cart and checkout. This independent student demo has no manufacturer affiliation. It takes no payments and ships no goods.

## Local setup

The Vue 2 client uses two local services.

1. For products, images, and reviews, create an empty SQL Server database. Run the [catalog script](SQL/SQL%20Server%20Database/catalog.sql) in that database, set the ASP.NET Core `ShoppingContext` connection string, and run the API in `shopping/Shopping` on port 40541.
2. For sign-in and order storage, run MongoDB and the Express app in `nodejs-express-mongodb` on port 8080.
3. Run the client below on port 8081 to match the Express development origin.

The earlier PHP implementation has a separate [MySQL sample](SQL/shopping-sql-bak.sql). The current client uses SQL Server for its catalog.

Use a fresh demo database and a clean browser session to avoid old catalog entries and cached carts. Use fictional data only. Keep these legacy services off the public internet.

## Client

```sh
npm ci --legacy-peer-deps
npm run serve -- --port 8081
```

Run `npm run build` for a production bundle. The legacy build uses Vue CLI 4 and webpack 4.

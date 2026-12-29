-- Run in a new, empty SQL Server demo database pointed to by ShoppingContext.
SET XACT_ABORT ON;
BEGIN TRANSACTION;
CREATE TABLE dbo.product (
    productId int PRIMARY KEY,
    productName nvarchar(40) NOT NULL,
    productPrice int NOT NULL,
    productDescription nvarchar(1000) NOT NULL
);
CREATE TABLE dbo.[image] (
    imageId int PRIMARY KEY,
    productId int NOT NULL REFERENCES dbo.product(productId),
    imageUrl nvarchar(100) NOT NULL
);
CREATE TABLE dbo.review (
    reviewId int IDENTITY(1,1) PRIMARY KEY,
    email nvarchar(254) NOT NULL,
    productId int NOT NULL REFERENCES dbo.product(productId),
    rating int NOT NULL,
    [text] nvarchar(1000) NOT NULL
);
INSERT INTO dbo.product (productId, productName, productPrice, productDescription) VALUES
(1, 'Camera Phone', 1300, 'A blue dual-camera phone with a bright display and 512 GB of storage for photos and video.'),
(2, 'Travel Phone', 1044, 'A pocket-sized phone with two SIM slots and 256 GB of space for offline maps and travel photos.'),
(3, 'Compact Phone', 929, 'A small, lightweight phone for calls, messages and music with 128 GB of storage.'),
(4, 'Studio Laptop', 4850, 'A wide-screen laptop with a dedicated graphics processor and extra storage for creative work.'),
(5, 'Travel Laptop', 3938, 'A lightweight notebook with a compact keyboard and a matte screen for working on the move.');
INSERT INTO dbo.[image] (imageId, productId, imageUrl) VALUES
(1, 1, '/assets/item-1-1.svg'),
(2, 1, '/assets/item-1-2.svg'),
(3, 1, '/assets/item-1-3.svg'),
(4, 1, '/assets/item-1-4.svg'),
(5, 2, '/assets/item-2-1.svg'),
(6, 2, '/assets/item-2-2.svg'),
(7, 2, '/assets/item-2-3.svg'),
(8, 2, '/assets/item-2-4.svg'),
(9, 3, '/assets/item-3-1.svg'),
(10, 3, '/assets/item-3-2.svg'),
(11, 3, '/assets/item-3-3.svg'),
(12, 3, '/assets/item-3-4.svg'),
(13, 4, '/assets/item-4-1.svg'),
(15, 4, '/assets/item-4-2.svg'),
(16, 4, '/assets/item-4-3.svg'),
(17, 4, '/assets/item-4-4.svg'),
(18, 5, '/assets/item-5-1.svg'),
(19, 5, '/assets/item-5-2.svg'),
(20, 5, '/assets/item-5-3.svg'),
(21, 5, '/assets/item-5-4.svg');
INSERT INTO dbo.review (email, productId, rating, [text]) VALUES
('demo@example.test', 1, 4, 'The color options are easy to compare.'),
('demo@example.test', 2, 4, 'I like the compact layout of the gallery.'),
('demo@example.test', 3, 3, 'I would like more storage options.');
COMMIT TRANSACTION;

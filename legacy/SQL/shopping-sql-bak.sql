-- phpMyAdmin SQL Dump
-- version 5.1.1
-- https://www.phpmyadmin.net/
--
-- Host: 127.0.0.1
-- Generation Time: Mar 08, 2022 at 03:53 PM
-- Server version: 10.4.22-MariaDB
-- PHP Version: 7.4.27

SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
START TRANSACTION;
SET time_zone = "+00:00";


/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;

--
-- Database: `shopping`
--

-- --------------------------------------------------------

--
-- Table structure for table `cart`
--

CREATE TABLE `cart` (
  `cartId` int(11) NOT NULL,
  `productId` int(40) NOT NULL,
  `cartItemQty` int(40) NOT NULL,
  `email` varchar(40) NOT NULL,
  `price` int(40) NOT NULL,
  `totalPrice` int(40) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

--
-- Dumping data for table `cart`
--

INSERT INTO `cart` (`cartId`, `productId`, `cartItemQty`, `email`, `price`, `totalPrice`) VALUES
(7, 1, 1, 'demo@example.test', 1300, 1300);

-- --------------------------------------------------------

--
-- Table structure for table `image`
--

CREATE TABLE `image` (
  `imageId` int(40) NOT NULL,
  `productId` int(40) NOT NULL,
  `imageUrl` varchar(100) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

--
-- Dumping data for table `image`
--

INSERT INTO `image` (`imageId`, `productId`, `imageUrl`) VALUES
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

-- --------------------------------------------------------

--
-- Table structure for table `orders`
--

CREATE TABLE `orders` (
  `email` varchar(500) NOT NULL,
  `orderId` int(50) NOT NULL,
  `orderTotal` int(100) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

--
-- Dumping data for table `orders`
--

INSERT INTO `orders` (`email`, `orderId`, `orderTotal`) VALUES
('demo@example.test', 6, 1300);

-- --------------------------------------------------------

--
-- Table structure for table `product`
--

CREATE TABLE `product` (
  `productId` int(40) NOT NULL,
  `productName` varchar(40) NOT NULL,
  `productPrice` int(40) NOT NULL,
  `productDescription` varchar(1000) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

--
-- Dumping data for table `product`
--

INSERT INTO `product` (`productId`, `productName`, `productPrice`, `productDescription`) VALUES
(1, 'Camera Phone', 1300, 'A blue dual-camera phone with a bright display and 512 GB of storage for photos and video.'),
(2, 'Travel Phone', 1044, 'A pocket-sized phone with two SIM slots and 256 GB of space for offline maps and travel photos.'),
(3, 'Compact Phone', 929, 'A small, lightweight phone for calls, messages and music with 128 GB of storage.'),
(4, 'Studio Laptop', 4850, 'A wide-screen laptop with a dedicated graphics processor and extra storage for creative work.'),
(5, 'Travel Laptop', 3938, 'A lightweight notebook with a compact keyboard and a matte screen for working on the move.');

-- --------------------------------------------------------

--
-- Table structure for table `review`
--

CREATE TABLE `review` (
  `reviewId` int(40) NOT NULL,
  `email` varchar(40) NOT NULL,
  `productId` int(40) NOT NULL,
  `rating` int(40) NOT NULL,
  `text` varchar(1000) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

--
-- Dumping data for table `review`
--

INSERT INTO `review` (`reviewId`, `email`, `productId`, `rating`, `text`) VALUES
(1, 'demo@example.test', 1, 4, 'The color options are easy to compare.'),
(2, 'demo@example.test', 2, 4, 'I like the compact layout of the gallery.'),
(3, 'demo@example.test', 3, 3, 'I would like more storage options.');

-- --------------------------------------------------------

--
-- Table structure for table `user`
--

CREATE TABLE `user` (
  `email` varchar(40) NOT NULL,
  `password` varchar(40) NOT NULL,
  `name` varchar(40) NOT NULL,
  `userImage` varchar(40) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

--
-- Dumping data for table `user`
--

INSERT INTO `user` (`email`, `password`, `name`, `userImage`) VALUES
('demo@example.test', 'demo', 'Demo', './assets/image-avatar-post-login.svg');

--
-- Indexes for dumped tables
--

--
-- Indexes for table `cart`
--
ALTER TABLE `cart`
  ADD PRIMARY KEY (`cartId`);

--
-- Indexes for table `image`
--
ALTER TABLE `image`
  ADD PRIMARY KEY (`imageId`);

--
-- Indexes for table `orders`
--
ALTER TABLE `orders`
  ADD PRIMARY KEY (`orderId`);

--
-- Indexes for table `product`
--
ALTER TABLE `product`
  ADD PRIMARY KEY (`productId`);

--
-- Indexes for table `review`
--
ALTER TABLE `review`
  ADD PRIMARY KEY (`reviewId`);

--
-- Indexes for table `user`
--
ALTER TABLE `user`
  ADD PRIMARY KEY (`email`);

--
-- AUTO_INCREMENT for dumped tables
--

--
-- AUTO_INCREMENT for table `cart`
--
ALTER TABLE `cart`
  MODIFY `cartId` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=35;

--
-- AUTO_INCREMENT for table `orders`
--
ALTER TABLE `orders`
  MODIFY `orderId` int(50) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=23;

--
-- AUTO_INCREMENT for table `review`
--
ALTER TABLE `review`
  MODIFY `reviewId` int(40) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=25;
COMMIT;

/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;

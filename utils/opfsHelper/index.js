
// import opfsHelper from '/lib/bobber/utils/opfsHelper/index.js';

"use strict";

let CACHE_LIMIT = 10;

let handleCache = new Map();


let opfsHelper = {

	handles: {

		get( path ){

			if( !handleCache.has( path ) ) return null;

			let value = handleCache.get( path );

			handleCache.delete( path );

			handleCache.set( path, value );

			return value;

		},

		set( path, value ){

			if( handleCache.has( path ) ) {

				handleCache.delete( path );

			} else

			if( handleCache.size >= CACHE_LIMIT ){

				let oldestKey = handleCache.keys().next().value; // Удаляем самый старый

				handleCache.delete(oldestKey);

			}

			handleCache.set( path, value );

		}

	},

	async root(){

		if( !handleCache.has( '/' ) ){

			let root = await navigator.storage.getDirectory();

			this.handles.set( '/', root );

		}

		return handleCache.get( '/' );

	},

	async fileHandle( path, create = false ){

		let { handles } = this;

		let parts = path.split( '/' ).filter( Boolean );

		let fileName = parts.pop(); 

		let currentDirHandle = await this.root(); // Корень берется из кэша '/'

		let currentPath = '';

		for( let dirName of parts ){

			currentPath = currentPath ? `${currentPath}/${dirName}` : dirName;

			let dirHandle = handles.get( currentPath );

			if( !dirHandle ){

				dirHandle = await currentDirHandle.getDirectoryHandle( dirName, { create } );

				handles.set( currentPath, dirHandle );

			}

			currentDirHandle = dirHandle;

		}

		let filePath = currentPath ? `${currentPath}/${fileName}` : fileName;

		let fileHandle = handles.get( filePath );

		return { dirHandle: currentDirHandle, fileHandle, filePath, fileName };

	}

};

export default opfsHelper;
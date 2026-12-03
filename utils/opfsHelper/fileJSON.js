
// import { FileJSON } from '/lib/bobber/utils/opfsHelper/fileJSON.js';

import opfsHelper from '/lib/bobber/utils/opfsHelper/index.js';

import { File } from '/lib/bobber/utils/opfsHelper/file.js';

"use strict";


class FileJSON extends File {

	constructor( path ){

		super( path );

	};	

	async write( data ){

        let { handles } = opfsHelper;
		
		let { fileHandle, dirHandle, fileName, filePath } = await opfsHelper.fileHandle( this.path, true );

        let finalFileHandle = fileHandle || await dirHandle.getFileHandle( fileName, { create: true } );

        if( !fileHandle ){

            handles.set( filePath, finalFileHandle );

        }

        let writable = await finalFileHandle.createWritable();

        await writable.write( JSON.stringify( data, null, 2 ) );

        await writable.close();





			//let writable = await fileHandle.createWritable();

			//await writable.write( JSON.stringify( this.config, null, '\t') );

			//await writable.close();







    };

    async read(){
		
		let { handles } = opfsHelper;

		try {

            let { fileHandle, dirHandle, fileName, filePath } = await opfsHelper.fileHandle( this.path, false );
			
			let finalFileHandle = fileHandle || await dirHandle.getFileHandle( fileName, { create: false } );

            if( !fileHandle ){

				handles.set( filePath, finalFileHandle );

            }

            let file = await finalFileHandle.getFile();

			let text = await file.text();

			return text ? JSON.parse(text) : null;

        } catch ( error ) {

			if (error.name === 'NotFoundError') return null;

            throw error;

        }

    }

}


export { FileJSON };
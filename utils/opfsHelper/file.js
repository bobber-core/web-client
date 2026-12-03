
// import { File } from '/lib/bobber/utils/opfsHelper/file.js';

import opfsHelper from '/lib/bobber/utils/opfsHelper/index.js';

"use strict";


class File{

	path = null; 

	constructor( path ){

		this.path = path;

	};

    async exists(){

		let { path } = this;

		let { handles } = opfsHelper;

        try {

			let { dirHandle, fileHandle, fileName, filePath } = await opfsHelper.fileHandle( path, false );

            if( fileHandle ) return true;

            let freshFileHandle = await dirHandle.getFileHandle( fileName, { create: false } );

			handles.set( filePath, freshFileHandle );

            return true;

        } catch ( error ) {

            if( error.name === 'NotFoundError' ) return false;

            throw error;

        }

    }

}


export { File };
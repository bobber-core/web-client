
// import { openFile } from '/lib/bobber/utils/fileReader.js';

import toaster from '/lib/bobber/control/toaster/index.js';

"use strict";

export function openFile( accept = '*/*' ){

	return new Promise( resolve => {

		let input = document.createElement( 'input' );

		input.type = 'file';

		input.accept = accept;

		input.addEventListener( 'change', e => {

			let file = e.target.files[ 0 ];

			resolve( file || null );

		});

		input.addEventListener( 'cancel', () => {

			//console.log( '[openFile]', 'отмена выбора файла' );
			
			resolve( null );

		});

		input.click();

	});

}

export function openFiles( accept = '*/*' ){

	return new Promise( resolve => {

		let input = document.createElement( 'input' );

		input.type = 'file';
		input.multiple = true;
		input.accept = accept;

		input.addEventListener( 'change', e => {

			let files = Array.from( e.target.files );

			resolve( files.length > 0 ? files : null );

		});

		input.addEventListener( 'cancel', () => {

			//console.log( '[openFiles]', 'отмена выбора файлов' );

			resolve( null );

		});

		input.click();

	});

}


export async function readJsonFile(){

	let text = await readTextFile( '.json' );

	if( !text ) return null;

	try{

		return JSON.parse( text );

	} catch ( error ) {

		console.error( 'Ошибка парсинга JSON:', error );

		return undefined;

	}

}

export async function readJsonFiles(){

	let files = await openFiles( '.json' );

	if( !files ) return null;

	let results = [];

	for( let file of files ){

		try{

			let text = await file.text();

			results.push( JSON.parse( text ) );

		} catch ( error ) {

			console.error( `Ошибка парсинга JSON в файле ${file.name}:`, error );

			toaster.error( `Ошибка парсинга JSON в файле ${file.name}. Файл пропущен при чтении` );

			// Если один файл битый, не ломаем весь импорт, просто пропускаем его

		}

	}

	return results.length > 0 ? results : undefined;

}

export async function readTextFile( accept = '*/*' ){

	let file = await openFile( accept );

	if( !file ) return null;

	return await file.text();

}

export async function readBinaryFile( accept = '*/*' ){

	let file = await openFile( accept );

	if (!file) return null;

	return await file.arrayBuffer();

}





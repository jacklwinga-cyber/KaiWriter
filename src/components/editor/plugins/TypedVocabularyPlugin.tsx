import {useEffect} from 'react';
import {useLexicalComposerContext} from '@lexical/react/LexicalComposerContext';
import {registerTypedVocabulary} from './typedVocabularyLearning';

export function TypedVocabularyPlugin({language}:{language:string}){
 const [editor]=useLexicalComposerContext();
 useEffect(()=>registerTypedVocabulary(editor,language),[editor,language]);
 return null;
}

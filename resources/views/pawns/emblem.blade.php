<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100">
    <circle cx="50" cy="50" r="50" fill="{{ $watermark ? '#eef0f2' : '#29475f' }}"/>
    <path d="M23 23V77H78" fill="none" stroke="#ffffff" stroke-width="2.6"/>
    <path d="M31 71V57H38V71ZM53 71V52H60V71Z" fill="{{ $watermark ? '#fbf6f5' : '#ed675a' }}"/>
    <path d="M42 71V46H49V71ZM64 71V41H71V71Z" fill="{{ $watermark ? '#fcf9ed' : '#ffc84f' }}"/>
    <path d="M30 48L45 32L57 43L75 26" fill="none" stroke="{{ $watermark ? '#ffffff' : '#54d6ee' }}" stroke-width="2.5"/>
    <path d="M66 25L79 22L76 35Z" fill="{{ $watermark ? '#ffffff' : '#54d6ee' }}"/>
</svg>
